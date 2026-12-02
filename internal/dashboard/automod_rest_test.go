package dashboard

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/automod"
)

func TestSupabaseRESTAutoModReadUsesUserJWTAndGuildScope(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			t.Errorf("method = %s", r.Method)
		}
		if r.Header.Get("Authorization") != "Bearer user-access-token" {
			t.Errorf("authorization = %q", r.Header.Get("Authorization"))
		}
		if r.URL.Query().Get("guild_id") != "eq.123456789012345678" {
			t.Errorf("guild filter = %q", r.URL.Query().Get("guild_id"))
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`[{"policy":"balanced","config":{"enabled":true,"min_enforcement_confidence":90,"spam":{"enabled":true,"threshold":5,"window_seconds":10},"mentions":{"enabled":true,"threshold":8,"window_seconds":10},"links":{"enabled":false,"threshold":1,"window_seconds":60}}}]`))
	}))
	defer server.Close()

	client := NewSupabaseREST(server.URL, "publishable")
	got, err := client.GetAutoModConfig(context.Background(), "user-access-token", "123456789012345678")
	if err != nil {
		t.Fatal(err)
	}
	if got.Policy != automod.PolicyBalanced || got.MinEnforcementConfidence != 90 || got.Spam.Threshold != 5 {
		t.Fatalf("unexpected AutoMod config: %+v", got)
	}
}

func TestSupabaseRESTAutoModUpdateUsesUserJWTAndAuditedActor(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			t.Errorf("method = %s", r.Method)
		}
		if r.Header.Get("Authorization") != "Bearer user-access-token" {
			t.Errorf("authorization = %q", r.Header.Get("Authorization"))
		}
		if !strings.Contains(r.Header.Get("Prefer"), "resolution=merge-duplicates") {
			t.Errorf("missing upsert preference: %q", r.Header.Get("Prefer"))
		}
		var body map[string]json.RawMessage
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		var actor string
		if err := json.Unmarshal(body["updated_by"], &actor); err != nil || actor != "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" {
			t.Errorf("updated_by = %q, err=%v", actor, err)
		}
		var policy string
		if err := json.Unmarshal(body["policy"], &policy); err != nil || policy != "balanced" {
			t.Errorf("policy = %q, err=%v", policy, err)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusCreated)
		_, _ = w.Write([]byte(`[{"policy":"balanced","config":{"enabled":true,"min_enforcement_confidence":90,"spam":{"enabled":true,"threshold":5,"window_seconds":10},"mentions":{"enabled":true,"threshold":8,"window_seconds":10},"links":{"enabled":false,"threshold":1,"window_seconds":60}}}]`))
	}))
	defer server.Close()

	cfg := automod.DefaultConfig()
	cfg.Policy = automod.PolicyBalanced
	cfg.MinEnforcementConfidence = 90
	cfg.Spam.Threshold = 5
	client := NewSupabaseREST(server.URL, "publishable")
	got, err := client.UpdateAutoModConfig(context.Background(), "user-access-token", "123456789012345678", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", cfg)
	if err != nil {
		t.Fatal(err)
	}
	if got.Policy != automod.PolicyBalanced || got.Spam.Threshold != 5 {
		t.Fatalf("unexpected updated config: %+v", got)
	}
}

func TestSupabaseRESTAutoModRejectsUnsafeConfigBeforeRequest(t *testing.T) {
	called := false
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		called = true
	}))
	defer server.Close()

	cfg := automod.DefaultConfig()
	cfg.MinEnforcementConfidence = 79
	client := NewSupabaseREST(server.URL, "publishable")
	if _, err := client.UpdateAutoModConfig(context.Background(), "token", "123456789012345678", "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", cfg); err == nil {
		t.Fatal("unsafe confidence threshold should be rejected")
	}
	if called {
		t.Fatal("invalid config must not reach Supabase")
	}
}
