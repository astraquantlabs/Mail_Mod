package dashboard

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"

	"testing"
)

func TestSupabaseRESTUsesUserJWTForGuildSettings(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer user-access-token" {
			t.Errorf("authorization header = %q", r.Header.Get("Authorization"))
		}
		if r.Header.Get("apikey") != "sb_publishable_test" {
			t.Errorf("apikey header = %q", r.Header.Get("apikey"))
		}
		if r.URL.Query().Get("guild_id") != "eq.123456789012345678" {
			t.Errorf("guild filter = %q", r.URL.Query().Get("guild_id"))
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`[{"guild_id":"123456789012345678","settings":{"prefix":"!"},"revision":2,"updated_at":"2026-12-01T00:00:00Z"}]`))
	}))
	defer server.Close()
	client := NewSupabaseREST(server.URL, "sb_publishable_test")
	got, err := client.GetGuildSettings(context.Background(), "user-access-token", "123456789012345678")
	if err != nil {
		t.Fatal(err)
	}
	var settings map[string]string
	if err := json.Unmarshal(got.Settings, &settings); err != nil {
		t.Fatal(err)
	}
	if settings["prefix"] != "!" || got.Revision != 2 {
		t.Fatalf("unexpected settings result: %+v", got)
	}
}
func TestSupabaseRESTRejectsNonObjectSettings(t *testing.T) {
	client := NewSupabaseREST("https://example.supabase.co", "sb_publishable_test")
	_, err := client.UpdateGuildSettings(context.Background(), "user-access-token", "123456789012345678", json.RawMessage(`["not","an","object"]`))
	if err == nil {
		t.Fatal("expected non-object settings to be rejected")
	}
}
func TestSupabaseRESTPatchSendsOnlySettingsField(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte("[]"))
			return
		}
		if r.Method != http.MethodPatch {
			t.Errorf("method=%s", r.Method)
		}
		body, _ := io.ReadAll(r.Body)
		if string(body) != `{"settings":{"prefix":"?"}}` {
			t.Errorf("patch body=%s", string(body))
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	client := NewSupabaseREST(server.URL, "publishable")
	// The no-content path performs a follow-up read; return an empty result to
	// prove the update cannot be reported as successful without a visible row.
	_, err := client.UpdateGuildSettings(context.Background(), "user-token", "123456789012345678", json.RawMessage(`{"prefix":"?"}`))
	if err == nil {
		t.Fatal("expected follow-up read to report no visible row")
	}
}
