package config

import "testing"

func TestLoadFromRequiresPrivateIdentityAndCredentials(t *testing.T) {
	_, err := LoadFrom(func(string) string { return "" })
	if err == nil {
		t.Fatal("expected missing required configuration to be rejected")
	}
}

func TestLoadFromAcceptsValidConfigurationAndDefaults(t *testing.T) {
	values := map[string]string{
		"DISCORD_TOKEN": "test-token-value",
		"OWNER_DISCORD_ID": "123456789012345678",
		"OWNER_GUILD_ID": "234567890123456789",
		"DISCORD_CLIENT_ID": "345678901234567890",
		"DISCORD_CLIENT_SECRET": "test-client-secret",
		"DISCORD_REDIRECT_URL": "https://dashboard.example.test/oauth/callback",
		"SESSION_SECRET": "0123456789abcdef0123456789abcdef",
	}
	cfg, err := LoadFrom(func(key string) string { return values[key] })
	if err != nil {
		t.Fatalf("LoadFrom returned error: %v", err)
	}
	if cfg.Prefix != "!" {
		t.Fatalf("default prefix = %q, want !", cfg.Prefix)
	}
	if cfg.ApplicationChannelID != "1574044677399912468" {
		t.Fatalf("application channel = %q", cfg.ApplicationChannelID)
	}
}

func TestLoadFromRejectsMalformedDiscordIDs(t *testing.T) {
	values := map[string]string{
		"DISCORD_TOKEN": "test-token-value",
		"OWNER_DISCORD_ID": "owner",
		"OWNER_GUILD_ID": "234567890123456789",
		"DISCORD_CLIENT_ID": "345678901234567890",
		"DISCORD_CLIENT_SECRET": "test-client-secret",
		"DISCORD_REDIRECT_URL": "https://dashboard.example.test/oauth/callback",
		"SESSION_SECRET": "0123456789abcdef0123456789abcdef",
	}
	if _, err := LoadFrom(func(key string) string { return values[key] }); err == nil {
		t.Fatal("expected malformed owner ID to be rejected")
	}
}
