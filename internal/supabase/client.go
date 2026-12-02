package supabase

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/config"
)

type Client struct {
	baseURL        string
	publishableKey string
	secretKey      string
	httpClient     *http.Client
}

func New(cfg config.Config) (*Client, error) {
	base, err := url.Parse(cfg.SupabaseURL)
	if err != nil || base.Scheme != "https" || base.Host == "" {
		return nil, fmt.Errorf("invalid Supabase project URL")
	}
	return &Client{
		baseURL:        strings.TrimRight(base.String(), "/"),
		publishableKey: cfg.SupabasePublishableKey,
		secretKey:      cfg.SupabaseSecretKey,
		httpClient:     &http.Client{Timeout: 8 * time.Second},
	}, nil
}

// NewWithHTTPClient is intended for deterministic tests and controlled transports.
func NewWithHTTPClient(projectURL, publishableKey, secretKey string, client *http.Client) (*Client, error) {
	base, err := url.Parse(projectURL)
	if err != nil || base.Scheme != "https" || base.Host == "" {
		return nil, fmt.Errorf("invalid Supabase project URL")
	}
	if publishableKey == "" || secretKey == "" || client == nil {
		return nil, fmt.Errorf("Supabase keys and HTTP client are required")
	}
	return &Client{baseURL: strings.TrimRight(base.String(), "/"), publishableKey: publishableKey, secretKey: secretKey, httpClient: client}, nil
}

// IsGuildApproved is a trusted bot-side allowlist check. It uses the server-only
// key and must never be exposed as a browser-facing endpoint.
func (c *Client) IsGuildApproved(ctx context.Context, guildID string) (bool, error) {
	if !validSnowflake(guildID) {
		return false, fmt.Errorf("invalid Discord guild ID")
	}
	query := url.Values{}
	query.Set("select", "guild_id")
	query.Set("guild_id", "eq."+guildID)
	query.Set("approved", "eq.true")
	query.Set("bot_installed", "eq.true")
	query.Set("limit", "1")
	endpoint := c.baseURL + "/rest/v1/guilds?" + query.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return false, fmt.Errorf("create guild authorization request: %w", err)
	}
	req.Header.Set("apikey", c.secretKey)
	req.Header.Set("Authorization", "Bearer "+c.secretKey)
	req.Header.Set("Accept", "application/json")
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return false, fmt.Errorf("query approved guild: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return false, fmt.Errorf("Supabase guild authorization returned HTTP %d", resp.StatusCode)
	}
	var rows []struct {
		GuildID string `json:"guild_id"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&rows); err != nil {
		return false, fmt.Errorf("decode guild authorization response: %w", err)
	}
	return len(rows) == 1 && rows[0].GuildID == guildID, nil
}

// DoAsUser performs a PostgREST request with the caller's verified Supabase
// access token. The publishable key is used as the project API key; RLS evaluates
// the user JWT. The privileged secret key is never sent on this path.
func (c *Client) DoAsUser(ctx context.Context, method, resourcePath, accessToken string, body httpBody) (*http.Response, error) {
	if accessToken == "" {
		return nil, fmt.Errorf("user access token is required")
	}
	if !strings.HasPrefix(resourcePath, "/rest/v1/") || strings.HasPrefix(resourcePath, "//") {
		return nil, fmt.Errorf("resource path must be a relative PostgREST path")
	}
	if strings.Contains(resourcePath, "://") {
		return nil, fmt.Errorf("absolute URLs are not allowed")
	}
	var reader = body
	req, err := http.NewRequestWithContext(ctx, method, c.baseURL+resourcePath, reader)
	if err != nil {
		return nil, fmt.Errorf("create user-scoped Supabase request: %w", err)
	}
	req.Header.Set("apikey", c.publishableKey)
	req.Header.Set("Authorization", "Bearer "+accessToken)
	req.Header.Set("Accept", "application/json")
	if reader != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("execute user-scoped Supabase request: %w", err)
	}
	return resp, nil
}

type httpBody interface{ Read([]byte) (int, error) }

func validSnowflake(value string) bool {
	if len(value) < 17 || len(value) > 20 {
		return false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}
