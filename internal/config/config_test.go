package config

import "testing"

func validEnvironment() map[string]string {
	return map[string]string{
		"APP_ENV":                  "development",
		"DISCORD_TOKEN":            "test-token-value",
		"DISCORD_APPLICATION_ID":   "345678901234567890",
		"OWNER_DISCORD_ID":         "123456789012345678",
		"OWNER_GUILD_ID":           "234567890123456789",
		"APPLICATION_CHANNEL_ID":   ApplicationChannelID,
		"SESSION_SECRET":           "0123456789abcdef0123456789abcdef",
		"CSRF_SECRET":              "abcdef0123456789abcdef0123456789",
		"SUPABASE_URL":             "https://project-ref.supabase.co",
		"SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test_key",
		"SUPABASE_SECRET_KEY":      "sb_secret_test_key",
		"SUPABASE_JWKS_URL":        "https://project-ref.supabase.co/auth/v1/.well-known/jwks.json",
		"SUPABASE_JWT_ISSUER":      "https://project-ref.supabase.co/auth/v1",
		"SUPABASE_DB_URL":          "postgresql://postgres:test-password@db.project-ref.supabase.co:5432/postgres?sslmode=require",
	}
}

func TestLoadFromRequiresCoreConfiguration(t *testing.T) {
	_, err := LoadFrom(func(string) string { return "" })
	if err == nil {
		t.Fatal("expected missing required configuration to be rejected")
	}
}

func TestLoadFromAcceptsValidConfigurationAndDefaults(t *testing.T) {
	values := validEnvironment()
	cfg, err := LoadFrom(func(key string) string { return values[key] })
	if err != nil {
		t.Fatalf("LoadFrom returned error: %v", err)
	}
	if cfg.DeploymentProfile != "programming" {
		t.Fatalf("default profile = %q, want programming", cfg.DeploymentProfile)
	}
	if cfg.CommandPrefix != "!" {
		t.Fatalf("default prefix = %q, want !", cfg.CommandPrefix)
	}
	if cfg.ApplicationChannelID != ApplicationChannelID {
		t.Fatalf("application channel = %q, want %q", cfg.ApplicationChannelID, ApplicationChannelID)
	}
	if cfg.DashboardAddr != "127.0.0.1:8080" {
		t.Fatalf("dashboard address = %q", cfg.DashboardAddr)
	}
}

func TestLoadFromRejectsMalformedDiscordIDs(t *testing.T) {
	values := validEnvironment()
	values["OWNER_DISCORD_ID"] = "owner"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected malformed owner ID to be rejected")
	}
}

func TestLoadFromRejectsSharedSessionAndCSRFSecrets(t *testing.T) {
	values := validEnvironment()
	values["CSRF_SECRET"] = values["SESSION_SECRET"]
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected identical session and CSRF secrets to be rejected")
	}
}

func TestLoadFromRequiresSecureCookiesInProduction(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "production"
	values["SESSION_COOKIE_SECURE"] = "false"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected insecure production cookie configuration to be rejected")
	}
}

func TestLoadFromRejectsPlaceholderSecrets(t *testing.T) {
	values := validEnvironment()
	values["SUPABASE_SECRET_KEY"] = "sb_secret_replace_me"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected placeholder secret to be rejected")
	}
}

func TestLoadFromAcceptsAutoModProfileAndRedisURL(t *testing.T) {
	values := validEnvironment()
	values["DEPLOYMENT_PROFILE"] = "automod"
	values["REDIS_URL"] = "rediss://:secret@example.redis.com:6380/0"
	cfg, err := LoadFrom(func(key string) string { return values[key] })
	if err != nil {
		t.Fatalf("LoadFrom returned error: %v", err)
	}
	if cfg.DeploymentProfile != "automod" {
		t.Fatalf("profile = %q, want automod", cfg.DeploymentProfile)
	}
	if cfg.RedisURL != values["REDIS_URL"] {
		t.Fatal("Redis URL was not loaded")
	}
}

func TestLoadFromRejectsUnknownDeploymentProfile(t *testing.T) {
	values := validEnvironment()
	values["DEPLOYMENT_PROFILE"] = "public"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected unknown deployment profile to be rejected")
	}
}

func TestLoadFromRejectsMalformedRedisURL(t *testing.T) {
	values := validEnvironment()
	values["REDIS_URL"] = "https://redis.example.com"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected malformed Redis URL to be rejected")
	}
}

func TestLoadFromRequiresRedisInProduction(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "production"
	values["SESSION_COOKIE_SECURE"] = "true"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected production configuration without Redis to be rejected")
	}
}
