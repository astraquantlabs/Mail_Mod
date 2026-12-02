package config

import (
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"
)

const ApplicationChannelID = "1574044677399912468"

var discordIDPattern = regexp.MustCompile(`^[0-9]{17,20}$`)

type Config struct {
	AppEnv               string
	DeploymentProfile    string
	RedisURL             string
	DiscordToken         string
	DiscordApplicationID string
	OwnerDiscordID       string
	OwnerGuildID         string
	ApplicationChannelID string
	CommandPrefix        string

	PublicBaseURL         string
	DashboardAddr         string
	AllowedOrigins        string
	SessionSecret         string
	CSRFSecret            string
	SessionCookieName     string
	SessionCookieSecure   bool
	SessionCookieSameSite string

	SupabaseURL            string
	SupabasePublishableKey string
	SupabaseSecretKey      string
	SupabaseDBURL          string

	CodeRunnerURL    string
	CodeRunnerAPIKey string

	LogLevel         string
	ShutdownTimeout  string
	HTTPReadTimeout  string
	HTTPWriteTimeout string
	HTTPIdleTimeout  string
}

// Load reads runtime configuration from the process environment.
func Load() (Config, error) {
	return LoadFrom(func(key string) string { return lookupEnv(key) })
}

// LoadFrom makes configuration validation deterministic and testable.
func LoadFrom(getenv func(string) string) (Config, error) {
	if getenv == nil {
		return Config{}, fmt.Errorf("configuration environment reader is required")
	}
	get := func(key string) string { return strings.TrimSpace(getenv(key)) }
	cfg := Config{
		AppEnv:                 get("APP_ENV"),
		DeploymentProfile:      get("DEPLOYMENT_PROFILE"),
		RedisURL:               get("REDIS_URL"),
		DiscordToken:           get("DISCORD_TOKEN"),
		DiscordApplicationID:   get("DISCORD_APPLICATION_ID"),
		OwnerDiscordID:         get("OWNER_DISCORD_ID"),
		OwnerGuildID:           get("OWNER_GUILD_ID"),
		ApplicationChannelID:   get("APPLICATION_CHANNEL_ID"),
		CommandPrefix:          get("COMMAND_PREFIX"),
		PublicBaseURL:          get("PUBLIC_BASE_URL"),
		DashboardAddr:          get("DASHBOARD_ADDR"),
		AllowedOrigins:         get("ALLOWED_ORIGINS"),
		SessionSecret:          getenv("SESSION_SECRET"),
		CSRFSecret:             getenv("CSRF_SECRET"),
		SessionCookieName:      get("SESSION_COOKIE_NAME"),
		SessionCookieSecure:    strings.EqualFold(get("SESSION_COOKIE_SECURE"), "true"),
		SessionCookieSameSite:  get("SESSION_COOKIE_SAME_SITE"),
		SupabaseURL:            get("SUPABASE_URL"),
		SupabasePublishableKey: get("SUPABASE_PUBLISHABLE_KEY"),
		SupabaseSecretKey:      getenv("SUPABASE_SECRET_KEY"),
		SupabaseDBURL:          getenv("SUPABASE_DB_URL"),
		CodeRunnerURL:          get("CODE_RUNNER_URL"),
		CodeRunnerAPIKey:       getenv("CODE_RUNNER_API_KEY"),
		LogLevel:               get("LOG_LEVEL"),
		ShutdownTimeout:        get("SHUTDOWN_TIMEOUT"),
		HTTPReadTimeout:        get("HTTP_READ_TIMEOUT"),
		HTTPWriteTimeout:       get("HTTP_WRITE_TIMEOUT"),
		HTTPIdleTimeout:        get("HTTP_IDLE_TIMEOUT"),
	}
	cfg.AppEnv = strings.ToLower(cfg.AppEnv)
	if cfg.AppEnv == "" {
		cfg.AppEnv = "development"
	}
	if cfg.AppEnv != "development" && cfg.AppEnv != "test" && cfg.AppEnv != "production" {
		return Config{}, fmt.Errorf("APP_ENV must be development, test, or production")
	}
	if cfg.DeploymentProfile == "" {
		cfg.DeploymentProfile = "programming"
	}
	if cfg.DeploymentProfile != "programming" && cfg.DeploymentProfile != "automod" {
		return Config{}, fmt.Errorf("DEPLOYMENT_PROFILE must be programming or automod")
	}
	if cfg.ApplicationChannelID == "" {
		cfg.ApplicationChannelID = ApplicationChannelID
	}
	if cfg.CommandPrefix == "" {
		cfg.CommandPrefix = "!"
	}
	if cfg.DashboardAddr == "" {
		cfg.DashboardAddr = "127.0.0.1:8080"
	}
	if cfg.SessionCookieName == "" {
		cfg.SessionCookieName = "programming_bot_session"
	}
	if cfg.SessionCookieSameSite == "" {
		cfg.SessionCookieSameSite = "lax"
	}
	if cfg.LogLevel == "" {
		cfg.LogLevel = "info"
	}
	switch strings.ToLower(cfg.LogLevel) {
	case "debug", "info", "warn", "error":
	default:
		return Config{}, fmt.Errorf("LOG_LEVEL must be debug, info, warn, or error")
	}
	if cfg.ShutdownTimeout == "" {
		cfg.ShutdownTimeout = "15s"
	}
	if cfg.HTTPReadTimeout == "" {
		cfg.HTTPReadTimeout = "10s"
	}
	if cfg.HTTPWriteTimeout == "" {
		cfg.HTTPWriteTimeout = "20s"
	}
	if cfg.HTTPIdleTimeout == "" {
		cfg.HTTPIdleTimeout = "60s"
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
		{"SUPABASE_DB_URL", cfg.SupabaseDBURL},
	}
	for _, item := range required {
		if strings.TrimSpace(item.value) == "" {
			return Config{}, fmt.Errorf("required environment variable %s is missing", item.key)
		}
		if isPlaceholder(item.value) {
			return Config{}, fmt.Errorf("%s still contains a placeholder value", item.key)
		}
	}
	for _, item := range []struct{ key, value string }{
		{"DISCORD_APPLICATION_ID", cfg.DiscordApplicationID},
		{"OWNER_DISCORD_ID", cfg.OwnerDiscordID},
		{"OWNER_GUILD_ID", cfg.OwnerGuildID},
		{"APPLICATION_CHANNEL_ID", cfg.ApplicationChannelID},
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
	for _, item := range []struct{ key, value string }{
		{"SUPABASE_URL", cfg.SupabaseURL},
	} {
		u, err := url.ParseRequestURI(item.value)
		if err != nil || u.Host == "" || u.Scheme != "https" {
			return Config{}, fmt.Errorf("%s must be a valid HTTPS URL", item.key)
		}
	}
	if cfg.RedisURL != "" {
		u, err := url.ParseRequestURI(cfg.RedisURL)
		if err != nil || u.Host == "" || (u.Scheme != "redis" && u.Scheme != "rediss") {
			return Config{}, fmt.Errorf("REDIS_URL must be a valid redis:// or rediss:// URL")
		}
	}
	if cfg.AppEnv == "production" && cfg.RedisURL != "" && !strings.HasPrefix(strings.ToLower(cfg.RedisURL), "rediss://") {
		return Config{}, fmt.Errorf("REDIS_URL must use rediss:// in production")
	}

	databaseURL, err := url.ParseRequestURI(cfg.SupabaseDBURL)
	if err != nil || databaseURL.Host == "" || (databaseURL.Scheme != "postgres" && databaseURL.Scheme != "postgresql") {
		return Config{}, fmt.Errorf("SUPABASE_DB_URL must be a valid postgres:// or postgresql:// URL")
	}
	sslMode := strings.ToLower(databaseURL.Query().Get("sslmode"))
	if sslMode != "require" && sslMode != "verify-ca" && sslMode != "verify-full" {
		return Config{}, fmt.Errorf("SUPABASE_DB_URL must set sslmode=require, verify-ca, or verify-full")
	}
	for _, item := range []struct{ key, value string }{
		{"SHUTDOWN_TIMEOUT", cfg.ShutdownTimeout},
		{"HTTP_READ_TIMEOUT", cfg.HTTPReadTimeout},
		{"HTTP_WRITE_TIMEOUT", cfg.HTTPWriteTimeout},
		{"HTTP_IDLE_TIMEOUT", cfg.HTTPIdleTimeout},
	} {
		duration, parseErr := time.ParseDuration(item.value)
		if parseErr != nil || duration <= 0 {
			return Config{}, fmt.Errorf("%s must be a positive Go duration", item.key)
		}
	}
	switch strings.ToLower(cfg.SessionCookieSameSite) {
	case "lax", "strict":
	case "none":
		if !cfg.SessionCookieSecure {
			return Config{}, fmt.Errorf("SESSION_COOKIE_SECURE must be true when SESSION_COOKIE_SAME_SITE=none")
		}
	default:
		return Config{}, fmt.Errorf("SESSION_COOKIE_SAME_SITE must be lax, strict, or none")
	}
	if cfg.AppEnv == "production" && cfg.RedisURL == "" {
		return Config{}, fmt.Errorf("REDIS_URL is required in production")
	}
	if cfg.AppEnv == "production" && strings.TrimSpace(cfg.AllowedOrigins) == "" {
		return Config{}, fmt.Errorf("ALLOWED_ORIGINS is required in production")
	}
	for _, rawOrigin := range strings.Split(cfg.AllowedOrigins, ",") {
		origin := strings.TrimSpace(strings.TrimRight(rawOrigin, "/"))
		if origin == "" {
			continue
		}
		parsed, parseErr := url.ParseRequestURI(origin)
		if parseErr != nil || parsed.Host == "" || parsed.User != nil || parsed.Path != "" || parsed.RawQuery != "" || parsed.Fragment != "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
			return Config{}, fmt.Errorf("ALLOWED_ORIGINS must contain comma-separated origin URLs without paths or credentials")
		}
		if cfg.AppEnv == "production" && parsed.Scheme != "https" {
			return Config{}, fmt.Errorf("ALLOWED_ORIGINS must use HTTPS in production")
		}
	}
	if cfg.AppEnv == "production" && !cfg.SessionCookieSecure {
		return Config{}, fmt.Errorf("SESSION_COOKIE_SECURE must be true in production")
	}
	if cfg.AppEnv == "production" && cfg.PublicBaseURL == "" {
		return Config{}, fmt.Errorf("PUBLIC_BASE_URL is required in production")
	}
	if cfg.PublicBaseURL != "" {
		u, err := url.ParseRequestURI(cfg.PublicBaseURL)
		if err != nil || u.Host == "" || (u.Scheme != "https" && !(cfg.AppEnv != "production" && u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
			return Config{}, fmt.Errorf("PUBLIC_BASE_URL must use HTTPS (localhost HTTP is allowed outside production)")
		}
	}
	if cfg.CodeRunnerURL != "" {
		u, err := url.ParseRequestURI(cfg.CodeRunnerURL)
		if err != nil || u.Host == "" || (u.Scheme != "https" && !(cfg.AppEnv != "production" && u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
			return Config{}, fmt.Errorf("CODE_RUNNER_URL must use HTTPS (localhost HTTP is allowed outside production)")
		}
	}
	return cfg, nil
}

func isPlaceholder(value string) bool {
	lower := strings.ToLower(strings.TrimSpace(value))
	return strings.Contains(lower, "replace_me") ||
		strings.Contains(lower, "replace_with") ||
		strings.Contains(lower, "your_project_ref") ||
		strings.Contains(lower, "your_database_password") ||
		strings.Contains(lower, "placeholder")
}
