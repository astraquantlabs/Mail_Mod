package dashboard

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/astraquantlabs/Program_bot-/internal/domain"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type AuthConfig struct {
	SupabaseURL           string
	PublishableKey        string
	PublicBaseURL         string
	CookieName            string
	CookieSecure          bool
	SessionCookieSameSite string
	SessionSecret         string
	OwnerDiscordID        string
	CSRFSecret            string
	AllowedOrigins        string
}
type tokenSet struct {
	AccessToken          string `json:"access_token"`
	RefreshToken         string `json:"refresh_token"`
	ProviderToken        string `json:"provider_token"`
	ProviderRefreshToken string `json:"provider_refresh_token"`
	ExpiresAt            int64  `json:"expires_at"`
}
type SupabaseAuth struct {
	cfg    AuthConfig
	client *http.Client
}

type authUser struct {
	ID           string         `json:"id"`
	AppMetadata  map[string]any `json:"app_metadata"`
	UserMetadata map[string]any `json:"user_metadata"`
	Identities   []struct {
		Provider     string         `json:"provider"`
		ID           string         `json:"id"`
		IdentityData map[string]any `json:"identity_data"`
	} `json:"identities"`
}
type tokenResponse struct {
	AccessToken          string   `json:"access_token"`
	RefreshToken         string   `json:"refresh_token"`
	ExpiresIn            int64    `json:"expires_in"`
	ProviderToken        string   `json:"provider_token"`
	ProviderRefreshToken string   `json:"provider_refresh_token"`
	User                 authUser `json:"user"`
}

func NewSupabaseAuth(cfg AuthConfig) *SupabaseAuth {
	return &SupabaseAuth{cfg: cfg, client: &http.Client{Timeout: 12 * time.Second}}
}

func (a *SupabaseAuth) Login(w http.ResponseWriter, r *http.Request) {
	verifier, err := randomToken(48)
	if err != nil {
		http.Error(w, "Unable to start sign-in.", 500)
		return
	}
	challengeBytes := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(challengeBytes[:])
	http.SetCookie(w, &http.Cookie{Name: "pb_pkce_verifier", Value: verifier, Path: "/auth", HttpOnly: true, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: 600})
	callback := strings.TrimRight(a.cfg.PublicBaseURL, "/") + "/auth/callback"
	target := strings.TrimRight(a.cfg.SupabaseURL, "/") + "/auth/v1/authorize"
	q := url.Values{}
	q.Set("provider", "discord")
	q.Set("redirect_to", callback)
	q.Set("code_challenge", challenge)
	q.Set("code_challenge_method", "s256")
	q.Set("scopes", "identify guilds")
	http.Redirect(w, r, target+"?"+q.Encode(), http.StatusFound)
}
func (a *SupabaseAuth) Callback(w http.ResponseWriter, r *http.Request) {
	if providerErr := r.URL.Query().Get("error"); providerErr != "" {
		http.Error(w, "Discord sign-in was not completed.", http.StatusUnauthorized)
		return
	}
	verifierCookie, err := r.Cookie("pb_pkce_verifier")
	http.SetCookie(w, &http.Cookie{Name: "pb_pkce_verifier", Value: "", Path: "/auth", HttpOnly: true, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: -1})
	if err != nil || verifierCookie.Value == "" {
		http.Error(w, "The sign-in verification cookie is missing. Restart sign-in.", http.StatusBadRequest)
		return
	}
	code := r.URL.Query().Get("code")
	if code == "" {
		http.Error(w, "Missing OAuth authorization code.", http.StatusBadRequest)
		return
	}
	payload, _ := json.Marshal(map[string]string{"auth_code": code, "code_verifier": verifierCookie.Value})
	req, err := http.NewRequestWithContext(r.Context(), http.MethodPost, strings.TrimRight(a.cfg.SupabaseURL, "/")+"/auth/v1/token?grant_type=pkce", bytes.NewReader(payload))
	if err != nil {
		http.Error(w, "Sign-in exchange failed.", 500)
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("apikey", a.cfg.PublishableKey)
	resp, err := a.client.Do(req)
	if err != nil {
		http.Error(w, "Sign-in service unavailable.", 502)
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		http.Error(w, "Sign-in exchange was rejected.", http.StatusUnauthorized)
		return
	}
	var tokens tokenResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&tokens); err != nil || tokens.AccessToken == "" || tokens.RefreshToken == "" {
		http.Error(w, "Invalid sign-in response.", 502)
		return
	}
	sealed, err := a.seal(tokenSet{AccessToken: tokens.AccessToken, RefreshToken: tokens.RefreshToken, ProviderToken: tokens.ProviderToken, ProviderRefreshToken: tokens.ProviderRefreshToken, ExpiresAt: time.Now().Add(time.Duration(tokens.ExpiresIn) * time.Second).Unix()})
	if err != nil {
		http.Error(w, "Unable to create secure session.", 500)
		return
	}
	http.SetCookie(w, &http.Cookie{Name: a.cookieName(), Value: sealed, Path: "/", HttpOnly: true, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: 60 * 60 * 24 * 30})
	http.Redirect(w, r, "/dashboard", http.StatusSeeOther)
}
func (a *SupabaseAuth) Logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(a.cookieName()); err == nil {
		if tokens, openErr := a.open(cookie.Value); openErr == nil {
			req, reqErr := http.NewRequestWithContext(r.Context(), http.MethodPost, strings.TrimRight(a.cfg.SupabaseURL, "/")+"/auth/v1/logout", nil)
			if reqErr == nil {
				req.Header.Set("apikey", a.cfg.PublishableKey)
				req.Header.Set("Authorization", "Bearer "+tokens.AccessToken)
				if resp, doErr := a.client.Do(req); doErr == nil {
					_ = resp.Body.Close()
				}
			}
		}
	}
	http.SetCookie(w, &http.Cookie{Name: a.cookieName(), Value: "", Path: "/", HttpOnly: true, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: -1})
	http.Redirect(w, r, "/", http.StatusSeeOther)
}
func (a *SupabaseAuth) Authenticate(w http.ResponseWriter, r *http.Request) (Identity, error) {
	cookie, err := r.Cookie(a.cookieName())
	if err != nil {
		return Identity{}, errors.New("session missing")
	}
	tokens, err := a.open(cookie.Value)
	if err != nil {
		return Identity{}, errors.New("session invalid")
	}
	if time.Now().Unix() >= tokens.ExpiresAt-30 {
		tokens, err = a.refresh(r.Context(), tokens.RefreshToken, tokens.ProviderToken, tokens.ProviderRefreshToken)
		if err != nil {
			return Identity{}, errors.New("session expired")
		}
		sealed, sealErr := a.seal(tokens)
		if sealErr == nil {
			http.SetCookie(w, &http.Cookie{Name: a.cookieName(), Value: sealed, Path: "/", HttpOnly: true, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: 60 * 60 * 24 * 30})
		}
	}
	user, err := a.fetchUser(r.Context(), tokens.AccessToken)
	if err != nil {
		return Identity{}, errors.New("Supabase session is not valid")
	}
	discordID := discordIdentity(user)
	return Identity{UserID: user.ID, DiscordUserID: discordID, GlobalOwner: discordID != "" && discordID == a.cfg.OwnerDiscordID, AccessToken: tokens.AccessToken, DiscordAccessToken: tokens.ProviderToken}, nil
}
func (a *SupabaseAuth) fetchUser(ctx context.Context, access string) (authUser, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimRight(a.cfg.SupabaseURL, "/")+"/auth/v1/user", nil)
	if err != nil {
		return authUser{}, err
	}
	req.Header.Set("apikey", a.cfg.PublishableKey)
	req.Header.Set("Authorization", "Bearer "+access)
	resp, err := a.client.Do(req)
	if err != nil {
		return authUser{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return authUser{}, fmt.Errorf("auth user endpoint returned %d", resp.StatusCode)
	}
	var user authUser
	err = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&user)
	return user, err
}
func (a *SupabaseAuth) refresh(ctx context.Context, refresh, providerAccess, providerRefresh string) (tokenSet, error) {
	body, _ := json.Marshal(map[string]string{"refresh_token": refresh})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(a.cfg.SupabaseURL, "/")+"/auth/v1/token?grant_type=refresh_token", bytes.NewReader(body))
	if err != nil {
		return tokenSet{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("apikey", a.cfg.PublishableKey)
	resp, err := a.client.Do(req)
	if err != nil {
		return tokenSet{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return tokenSet{}, fmt.Errorf("refresh rejected: %d", resp.StatusCode)
	}
	var result tokenResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&result); err != nil {
		return tokenSet{}, err
	}
	if result.AccessToken == "" || result.RefreshToken == "" {
		return tokenSet{}, errors.New("refresh response omitted tokens")
	}
	if result.ProviderToken == "" {
		result.ProviderToken = providerAccess
	}
	if result.ProviderRefreshToken == "" {
		result.ProviderRefreshToken = providerRefresh
	}
	return tokenSet{AccessToken: result.AccessToken, RefreshToken: result.RefreshToken, ProviderToken: result.ProviderToken, ProviderRefreshToken: result.ProviderRefreshToken, ExpiresAt: time.Now().Add(time.Duration(result.ExpiresIn) * time.Second).Unix()}, nil
}
func discordIdentity(user authUser) string {
	// user_metadata is editable by the authenticated user and must never be
	// used for authorization. Only Supabase-managed app_metadata and the
	// provider-linked Discord identity are trusted identity sources.
	if provider, ok := user.AppMetadata["provider"].(string); ok && strings.EqualFold(provider, "discord") {
		if value, ok := user.AppMetadata["provider_id"].(string); ok && validSnowflake(value) {
			return value
		}
	}
	for _, identity := range user.Identities {
		if identity.Provider != "discord" {
			continue
		}
		if validSnowflake(identity.ID) {
			return identity.ID
		}
		if value, ok := identity.IdentityData["sub"].(string); ok && validSnowflake(value) {
			return value
		}
	}
	return ""
}

func (a *SupabaseAuth) cookieSameSite() http.SameSite {
	switch strings.ToLower(a.cfg.SessionCookieSameSite) {
	case "strict":
		return http.SameSiteStrictMode
	case "none":
		return http.SameSiteNoneMode
	default:
		return http.SameSiteLaxMode
	}
}

func (a *SupabaseAuth) cookieName() string {
	if a.cfg.CookieName != "" {
		return a.cfg.CookieName
	}
	return "programming_bot_session"
}
func (a *SupabaseAuth) seal(tokens tokenSet) (string, error) {
	key := sha256.Sum256([]byte(a.cfg.SessionSecret))
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	plain, err := json.Marshal(tokens)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, plain, nil)
	return base64.RawURLEncoding.EncodeToString(sealed), nil
}
func (a *SupabaseAuth) open(value string) (tokenSet, error) {
	raw, err := base64.RawURLEncoding.DecodeString(value)
	if err != nil {
		return tokenSet{}, err
	}
	key := sha256.Sum256([]byte(a.cfg.SessionSecret))
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return tokenSet{}, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return tokenSet{}, err
	}
	if len(raw) < gcm.NonceSize() {
		return tokenSet{}, errors.New("session too short")
	}
	plain, err := gcm.Open(nil, raw[:gcm.NonceSize()], raw[gcm.NonceSize():], nil)
	if err != nil {
		return tokenSet{}, err
	}
	var tokens tokenSet
	err = json.Unmarshal(plain, &tokens)
	return tokens, err
}
func randomToken(size int) (string, error) {
	raw := make([]byte, size)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(raw), nil
}

func (a *SupabaseAuth) ListDiscordGuilds(ctx context.Context, providerAccessToken string) ([]domain.DiscordGuild, error) {
	if providerAccessToken == "" {
		return nil, errors.New("Discord provider token is unavailable; sign in again")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://discord.com/api/v10/users/@me/guilds", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+providerAccessToken)
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("Discord guild list returned HTTP %d", resp.StatusCode)
	}
	var raw []struct {
		ID          string `json:"id"`
		Name        string `json:"name"`
		Owner       bool   `json:"owner"`
		Permissions string `json:"permissions"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&raw); err != nil {
		return nil, err
	}
	result := make([]domain.DiscordGuild, 0, len(raw))
	for _, item := range raw {
		permissions, err := strconv.ParseInt(item.Permissions, 10, 64)
		if err != nil {
			continue
		}
		canManage := item.Owner || (permissions&0x20) != 0 || (permissions&0x8) != 0
		if validSnowflake(item.ID) {
			result = append(result, domain.DiscordGuild{ID: item.ID, Name: item.Name, Owner: item.Owner, Permissions: permissions, CanManage: canManage})
		}
	}
	return result, nil
}

func (a *SupabaseAuth) EnsureCSRF(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie("pb_csrf"); err == nil && a.validCSRF(cookie.Value) {
		return
	}
	random, err := randomToken(32)
	if err != nil {
		return
	}
	mac := hmac.New(sha256.New, []byte(a.cfg.CSRFSecret))
	_, _ = mac.Write([]byte(random))
	value := random + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	http.SetCookie(w, &http.Cookie{Name: "pb_csrf", Value: value, Path: "/", HttpOnly: false, Secure: a.cfg.CookieSecure, SameSite: a.cookieSameSite(), MaxAge: 60 * 60 * 24 * 30})
}
func (a *SupabaseAuth) ValidateCSRF(r *http.Request) bool {
	cookie, err := r.Cookie("pb_csrf")
	if err != nil {
		return false
	}
	header := r.Header.Get("X-CSRF-Token")
	if header == "" || subtle.ConstantTimeCompare([]byte(header), []byte(cookie.Value)) != 1 {
		return false
	}
	if !a.allowedOrigin(r.Header.Get("Origin")) {
		return false
	}
	return a.validCSRF(cookie.Value)
}
func (a *SupabaseAuth) validCSRF(value string) bool {
	parts := strings.Split(value, ".")
	if len(parts) != 2 || len(parts[0]) < 32 {
		return false
	}
	provided, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(a.cfg.CSRFSecret))
	_, _ = mac.Write([]byte(parts[0]))
	return hmac.Equal(provided, mac.Sum(nil))
}

func (a *SupabaseAuth) allowedOrigin(raw string) bool {
	if raw == "" || raw == "null" {
		return false
	}
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return false
	}
	origin := strings.ToLower(parsed.Scheme + "://" + parsed.Host)
	for _, allowed := range strings.Split(a.cfg.AllowedOrigins, ",") {
		candidate := strings.TrimSpace(strings.TrimRight(allowed, "/"))
		if candidate != "" && strings.EqualFold(origin, candidate) {
			return true
		}
	}
	return false
}
