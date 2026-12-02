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
	values["ALLOWED_ORIGINS"] = "https://dashboard.example.com"
	values["PUBLIC_BASE_URL"] = "https://dashboard.example.com"
	values["REDIS_URL"] = "rediss://redis.example.com:6380/0"
	values["SESSION_COOKIE_SECURE"] = "false"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected insecure production cookie configuration to be rejected")
	}
}

func TestLoadFromRejectsPlaceholderSessionSecret(t *testing.T) {
	values := validEnvironment()
	values["SESSION_SECRET"] = "replace_with_a_real_random_secret_value"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected placeholder session secret to be rejected")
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
	values["ALLOWED_ORIGINS"] = "https://dashboard.example.com"
	values["PUBLIC_BASE_URL"] = "https://dashboard.example.com"
	values["SESSION_COOKIE_SECURE"] = "true"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected production configuration without Redis to be rejected")
	}
}

func TestLoadFromDoesNotRequireUnusedSupabasePrivilegedOrJWKSSettings(t *testing.T) {
	values := validEnvironment()
	delete(values, "SUPABASE_SECRET_KEY")
	delete(values, "SUPABASE_JWKS_URL")
	delete(values, "SUPABASE_JWT_ISSUER")
	if _, err := LoadFrom(func(key string) string { return values[key] }); err != nil {
		t.Fatalf("LoadFrom should not require unused privileged/JWKS settings: %v", err)
	}
}

func TestLoadFromRejectsDatabaseConnectionsWithoutTLS(t *testing.T) {
	values := validEnvironment()
	values["SUPABASE_DB_URL"] = "postgresql://postgres:password@db.project-ref.supabase.co:5432/postgres?sslmode=disable"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected plaintext PostgreSQL connection to be rejected")
	}
}

func TestLoadFromRejectsInvalidHTTPTimeouts(t *testing.T) {
	for _, value := range []string{"0s", "-1s", "not-a-duration"} {
		t.Run(value, func(t *testing.T) {
			values := validEnvironment()
			values["HTTP_READ_TIMEOUT"] = value
			if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
				t.Fatalf("expected invalid HTTP read timeout %q to be rejected", value)
			}
		})
	}
}

func TestLoadFromNormalizesProductionEnvironmentCase(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "Production"
	values["ALLOWED_ORIGINS"] = "https://dashboard.example.com"
	values["PUBLIC_BASE_URL"] = "https://dashboard.example.com"
	values["REDIS_URL"] = "rediss://redis.example.com:6380/0"
	values["SESSION_COOKIE_SECURE"] = "false"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("mixed-case production environment must enforce secure cookies")
	}
}

func TestLoadFromRejectsUnknownLogLevel(t *testing.T) {
	values := validEnvironment()
	values["LOG_LEVEL"] = "verbose"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected unsupported log level to be rejected")
	}
}

func TestLoadFromRequiresTLSRedisInProduction(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "production"
	values["ALLOWED_ORIGINS"] = "https://dashboard.example.com"
	values["PUBLIC_BASE_URL"] = "https://dashboard.example.com"
	values["SESSION_COOKIE_SECURE"] = "true"
	values["REDIS_URL"] = "redis://redis.example.com:6379/0"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected plaintext Redis URL to be rejected in production")
	}
}

func TestLoadFromRequiresPublicHTTPSBaseURLInProduction(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "production"
	values["ALLOWED_ORIGINS"] = "https://dashboard.example.com"
	values["SESSION_COOKIE_SECURE"] = "true"
	values["REDIS_URL"] = "rediss://redis.example.com:6380/0"
	values["PUBLIC_BASE_URL"] = "http://dashboard.example.com"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected non-HTTPS production base URL to be rejected")
	}
}

func TestLoadFromRejectsInsecureProductionAllowedOrigin(t *testing.T) {
	values := validEnvironment()
	values["APP_ENV"] = "production"
	values["ALLOWED_ORIGINS"] = "http://dashboard.example.com"
	values["PUBLIC_BASE_URL"] = "https://dashboard.example.com"
	values["SESSION_COOKIE_SECURE"] = "true"
	values["REDIS_URL"] = "rediss://redis.example.com:6380/0"
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected insecure production allowed origin to be rejected")
	}
}
