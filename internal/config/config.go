package config

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

const ApplicationChannelID = "1574044677399912468"

var discordIDPattern = regexp.MustCompile(`^[0-9]{17,20}$`)

type Config struct {
	AppEnv                 string
	DiscordToken           string
	DiscordApplicationID   string
	OwnerDiscordID         string
	OwnerGuildID           string
	ApplicationChannelID   string
	CommandPrefix          string
	PublicBaseURL          string
	DashboardAddr          string
	TrustedProxyCIDRs      string
	SessionSecret          string
	SessionCookieName      string
	SessionCookieSecure    bool
	SessionCookieSameSite  string
	CSRFSecret             string
	AllowedOrigins         string
	SupabaseURL            string
	SupabasePublishableKey string
	SupabaseSecretKey      string
	SupabaseJWKSURL        string
	SupabaseJWTIssuer      string
	SupabaseDatabaseURL    string
	CodeRunnerURL          string
	CodeRunnerAPIKey       string
	LogLevel               string
	ShutdownTimeout        string
	HTTPReadTimeout        string
	HTTPWriteTimeout       string
	HTTPIdleTimeout        string
}

// Load reads process environment after optionally loading a local .env file.
// Missing .env is normal in hosted environments where variables are injected.
func Load() (Config, error) {
	return LoadFrom(lookupEnv)
}

func LoadFrom(getenv func(string) string) (Config, error) {
	if getenv == nil {
		return Config{}, fmt.Errorf("configuration environment reader is required")
	}
	get := func(key, fallback string) string {
		value := strings.TrimSpace(getenv(key))
		if value == "" { return fallback }
		return value
	}
	cfg := Config{
		AppEnv: get("APP_ENV", "development"),
		DiscordToken: get("DISCORD_TOKEN", ""),
		DiscordApplicationID: get("DISCORD_APPLICATION_ID", ""),
		OwnerDiscordID: get("OWNER_DISCORD_ID", ""),
		OwnerGuildID: get("OWNER_GUILD_ID", ""),
		ApplicationChannelID: get("APPLICATION_CHANNEL_ID", ApplicationChannelID),
		CommandPrefix: get("COMMAND_PREFIX", "!"),
		PublicBaseURL: get("PUBLIC_BASE_URL", "http://localhost:8080"),
		DashboardAddr: get("DASHBOARD_ADDR", "127.0.0.1:8080"),
		TrustedProxyCIDRs: get("TRUSTED_PROXY_CIDRS", ""),
		SessionSecret: get("SESSION_SECRET", ""),
		SessionCookieName: get("SESSION_COOKIE_NAME", "programming_bot_session"),
		SessionCookieSecure: strings.EqualFold(get("SESSION_COOKIE_SECURE", "false"), "true"),
		SessionCookieSameSite: get("SESSION_COOKIE_SAME_SITE", "lax"),
		CSRFSecret: get("CSRF_SECRET", ""),
		AllowedOrigins: get("ALLOWED_ORIGINS", "http://localhost:8080"),
		SupabaseURL: strings.TrimRight(get("SUPABASE_URL", ""), "/"),
		SupabasePublishableKey: get("SUPABASE_PUBLISHABLE_KEY", ""),
		SupabaseSecretKey: get("SUPABASE_SECRET_KEY", ""),
		SupabaseJWKSURL: get("SUPABASE_JWKS_URL", ""),
		SupabaseJWTIssuer: get("SUPABASE_JWT_ISSUER", ""),
		SupabaseDatabaseURL: get("SUPABASE_DB_URL", ""),
		CodeRunnerURL: get("CODE_RUNNER_URL", ""),
		CodeRunnerAPIKey: get("CODE_RUNNER_API_KEY", ""),
		LogLevel: get("LOG_LEVEL", "info"),
		ShutdownTimeout: get("SHUTDOWN_TIMEOUT", "15s"),
		HTTPReadTimeout: get("HTTP_READ_TIMEOUT", "10s"),
		HTTPWriteTimeout: get("HTTP_WRITE_TIMEOUT", "20s"),
		HTTPIdleTimeout: get("HTTP_IDLE_TIMEOUT", "60s"),
	}

	required := []struct{ key, value string }{
		{"DISCORD_TOKEN", cfg.DiscordToken},
		{"DISCORD_APPLICATION_ID", cfg.DiscordApplicationID},
		{"OWNER_DISCORD_ID", cfg.OwnerDiscordID},
		{"OWNER_GUILD_ID", cfg.OwnerGuildID},
		{"SESSION_SECRET", cfg.SessionSecret},
		{"CSRF_SECRET", cfg.CSRFSecret},
		{"SUPABASE_URL", cfg.SupabaseURL},
		{"SUPABASE_PUBLISHABLE_KEY", cfg.SupabasePublishableKey},
		{"SUPABASE_JWKS_URL", cfg.SupabaseJWKSURL},
		{"SUPABASE_JWT_ISSUER", cfg.SupabaseJWTIssuer},
		{"SUPABASE_DB_URL", cfg.SupabaseDatabaseURL},
	}
	for _, item := range required {
		if item.value == "" {
			return Config{}, fmt.Errorf("required environment variable %s is missing", item.key)
		}
	}
	for _, item := range []struct{ key, value string }{
		{"DISCORD_APPLICATION_ID", cfg.DiscordApplicationID},
		{"OWNER_DISCORD_ID", cfg.OwnerDiscordID},
		{"OWNER_GUILD_ID", cfg.OwnerGuildID},
	} {
		if !discordIDPattern.MatchString(item.value) {
			return Config{}, fmt.Errorf("%s must be a numeric Discord snowflake", item.key)
		}
	}
	if len(cfg.SessionSecret) < 32 {
		return Config{}, fmt.Errorf("SESSION_SECRET must contain at least 32 characters")
	}
	if len(cfg.CSRFSecret) < 32 {
		return Config{}, fmt.Errorf("CSRF_SECRET must contain at least 32 characters")
	}
	if cfg.SessionSecret == cfg.CSRFSecret {
		return Config{}, fmt.Errorf("SESSION_SECRET and CSRF_SECRET must be different")
	}
	if cfg.SessionCookieSameSite != "lax" && cfg.SessionCookieSameSite != "strict" {
		return Config{}, fmt.Errorf("SESSION_COOKIE_SAME_SITE must be lax or strict")
	}
	if cfg.AppEnv != "development" && cfg.AppEnv != "production" {
		return Config{}, fmt.Errorf("APP_ENV must be development or production")
	}
	if err := validateURL("SUPABASE_URL", cfg.SupabaseURL, true); err != nil { return Config{}, err }
	if err := validateURL("SUPABASE_JWKS_URL", cfg.SupabaseJWKSURL, true); err != nil { return Config{}, err }
	if err := validateURL("SUPABASE_JWT_ISSUER", cfg.SupabaseJWTIssuer, true); err != nil { return Config{}, err }
	if err := validateURL("PUBLIC_BASE_URL", cfg.PublicBaseURL, cfg.AppEnv == "production"); err != nil { return Config{}, err }
	if err := validateDatabaseURL(cfg.SupabaseDatabaseURL); err != nil { return Config{}, err }
	if cfg.SupabaseSecretKey == "" {
		return Config{}, fmt.Errorf("required environment variable SUPABASE_SECRET_KEY is missing")
	}
	if cfg.AppEnv == "production" && !cfg.SessionCookieSecure {
		return Config{}, fmt.Errorf("SESSION_COOKIE_SECURE must be true in production")
	}
	return cfg, nil
}

func validateDatabaseURL(raw string) error {\n parsed, err := url.ParseRequestURI(raw)\n if err != nil || parsed.Host == "" || (parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") { return fmt.Errorf("SUPABASE_DB_URL must be a PostgreSQL connection URL") }\n if parsed.Query().Get("sslmode") != "require" && parsed.Query().Get("sslmode") != "verify-ca" && parsed.Query().Get("sslmode") != "verify-full" { return fmt.Errorf("SUPABASE_DB_URL must require TLS with sslmode=require or stronger") }\n return nil\n}\n\nfunc validateURL(key, raw string, httpsOnly bool) error {
	parsed, err := url.ParseRequestURI(raw)
	if err != nil || parsed.Host == "" {
		return fmt.Errorf("%s must be an absolute URL", key)
	}
	if httpsOnly && parsed.Scheme != "https" {
		return fmt.Errorf("%s must use HTTPS", key)
	}
	if !httpsOnly && parsed.Scheme != "https" && !(parsed.Scheme == "http" && (parsed.Hostname() == "localhost" || parsed.Hostname() == "127.0.0.1")) {
		return fmt.Errorf("%s must use HTTPS (HTTP is allowed only for localhost development)", key)
	}
	return nil
}
