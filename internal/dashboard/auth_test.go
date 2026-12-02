package dashboard

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestSessionCookieEncryptionRoundTrip(t *testing.T) {
	auth := NewSupabaseAuth(AuthConfig{SessionSecret: "0123456789abcdef0123456789abcdef"})
	want := tokenSet{AccessToken: "access", RefreshToken: "refresh", ProviderToken: "discord-provider", ExpiresAt: 123456}
	sealed, err := auth.seal(want)
	if err != nil {
		t.Fatal(err)
	}
	got, err := auth.open(sealed)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("round trip mismatch: got %#v want %#v", got, want)
	}
}
func TestSessionCookieRejectsTampering(t *testing.T) {
	auth := NewSupabaseAuth(AuthConfig{SessionSecret: "0123456789abcdef0123456789abcdef"})
	sealed, err := auth.seal(tokenSet{AccessToken: "access", RefreshToken: "refresh", ExpiresAt: 123456})
	if err != nil {
		t.Fatal(err)
	}
	last := sealed[len(sealed)-1]
	replacement := byte('A')
	if last == 'A' {
		replacement = 'B'
	}
	tampered := sealed[:len(sealed)-1] + string(replacement)
	if _, err := auth.open(tampered); err == nil {
		t.Fatal("tampered cookie must not decrypt")
	}
}

func TestDiscordIdentityIgnoresUserEditableMetadata(t *testing.T) {
	user := authUser{
		UserMetadata: map[string]any{
			"discord_id":  "123456789012345678",
			"provider_id": "123456789012345678",
		},
	}
	if got := discordIdentity(user); got != "" {
		t.Fatalf("discordIdentity accepted user-editable metadata: %q", got)
	}
}

func TestDiscordIdentityUsesTrustedDiscordIdentity(t *testing.T) {
	user := authUser{
		AppMetadata: map[string]any{"provider": "discord", "provider_id": "123456789012345678"},
	}
	if got := discordIdentity(user); got != "123456789012345678" {
		t.Fatalf("discordIdentity() = %q, want trusted provider ID", got)
	}
}

func TestCookieSameSiteHonorsConfiguredPolicy(t *testing.T) {
	for _, test := range []struct {
		name string
		want http.SameSite
	}{
		{name: "lax", want: http.SameSiteLaxMode},
		{name: "strict", want: http.SameSiteStrictMode},
		{name: "none", want: http.SameSiteNoneMode},
	} {
		t.Run(test.name, func(t *testing.T) {
			auth := NewSupabaseAuth(AuthConfig{SessionCookieSameSite: test.name})
			if got := auth.cookieSameSite(); got != test.want {
				t.Fatalf("cookieSameSite() = %v, want %v", got, test.want)
			}
		})
	}
}

func TestDiscordIdentityUsesLinkedDiscordProviderIdentity(t *testing.T) {
	var user authUser
	if err := json.Unmarshal([]byte(`{"identities":[{"provider":"discord","id":"123456789012345678"}]}`), &user); err != nil {
		t.Fatal(err)
	}
	if got := discordIdentity(user); got != "123456789012345678" {
		t.Fatalf("discordIdentity() = %q, want linked Discord provider ID", got)
	}
}

func TestDiscordIdentityIgnoresOtherLinkedProviders(t *testing.T) {
	var user authUser
	if err := json.Unmarshal([]byte(`{"identities":[{"provider":"google","id":"123456789012345678"}]}`), &user); err != nil {
		t.Fatal(err)
	}
	if got := discordIdentity(user); got != "" {
		t.Fatalf("discordIdentity accepted a non-Discord provider: %q", got)
	}
}

func TestDiscordIdentityIgnoresNonDiscordAppMetadataProviderID(t *testing.T) {
	user := authUser{
		AppMetadata: map[string]any{
			"provider":    "google",
			"provider_id": "123456789012345678",
		},
	}
	if got := discordIdentity(user); got != "" {
		t.Fatalf("discordIdentity accepted a non-Discord app metadata provider ID: %q", got)
	}
}
