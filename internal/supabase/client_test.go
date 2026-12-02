package supabase

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestIsGuildApprovedUsesServerCredentialAndChecksGuildState(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/rest/v1/guilds" {
			t.Fatalf("path = %q", r.URL.Path)
		}
		if r.URL.Query().Get("guild_id") != "eq.123456789012345678" {
			t.Fatalf("guild filter = %q", r.URL.Query().Get("guild_id"))
		}
		if r.URL.Query().Get("approved") != "eq.true" || r.URL.Query().Get("bot_installed") != "eq.true" {
			t.Fatal("approval and installation filters are required")
		}
		if r.Header.Get("apikey") != "server-secret" || r.Header.Get("Authorization") != "Bearer server-secret" {
			t.Fatal("trusted allowlist check must use server credential")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `[{"guild_id":"123456789012345678"}]`)
	}))
	defer server.Close()
	client, err := NewWithHTTPClient(server.URL, "publishable", "server-secret", server.Client())
	if err != nil {
		t.Fatal(err)
	}
	approved, err := client.IsGuildApproved(context.Background(), "123456789012345678")
	if err != nil {
		t.Fatal(err)
	}
	if !approved {
		t.Fatal("expected approved and installed guild")
	}
}

func TestIsGuildApprovedRejectsMalformedIDWithoutRequest(t *testing.T) {
	client, err := NewWithHTTPClient("https://project.supabase.co", "publishable", "secret", http.DefaultClient)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := client.IsGuildApproved(context.Background(), "not-a-guild"); err == nil {
		t.Fatal("expected malformed guild ID to be rejected")
	}
}

func TestDoAsUserNeverSendsServerSecret(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("apikey") != "publishable" {
			t.Fatalf("apikey = %q", r.Header.Get("apikey"))
		}
		if r.Header.Get("Authorization") != "Bearer user-jwt" {
			t.Fatalf("authorization = %q", r.Header.Get("Authorization"))
		}
		if strings.Contains(r.Header.Get("Authorization"), "server-secret") {
			t.Fatal("server secret leaked into user-scoped request")
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	client, err := NewWithHTTPClient(server.URL, "publishable", "server-secret", server.Client())
	if err != nil {
		t.Fatal(err)
	}
	resp, err := client.DoAsUser(context.Background(), http.MethodGet, "/rest/v1/guild_settings?select=guild_id", "user-jwt", nil)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("status = %d", resp.StatusCode)
	}
}

func TestDoAsUserRejectsAbsoluteAndNonPostgRESTPaths(t *testing.T) {
	client, err := NewWithHTTPClient("https://project.supabase.co", "publishable", "server-secret", http.DefaultClient)
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"https://attacker.example/rest/v1/guilds", "//attacker.example", "/auth/v1/user"} {
		if _, err := client.DoAsUser(context.Background(), http.MethodGet, path, "user-jwt", nil); err == nil {
			t.Fatalf("expected path %q to be rejected", path)
		}
	}
}
