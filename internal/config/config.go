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
	DiscordToken         string
	OwnerDiscordID       string
	OwnerGuildID         string
	DiscordClientID      string
	DiscordClientSecret  string
	DiscordRedirectURL   string
	SessionSecret        string
	Prefix               string
	DashboardAddr        string
	SQLitePath           string
	ApplicationChannelID string
}

// Load reads runtime configuration from the process environment.
func Load() (Config, error) {
	return LoadFrom(func(key string) string { return lookupEnv(key) })
}

// LoadFrom is separated from os.Getenv to make configuration validation testable.
func LoadFrom(getenv func(string) string) (Config, error) {
	if getenv == nil {
		return Config{}, fmt.Errorf("configuration environment reader is required")
	}
	cfg := Config{
		DiscordToken:         strings.TrimSpace(getenv("DISCORD_TOKEN")),
		OwnerDiscordID:       strings.TrimSpace(getenv("OWNER_DISCORD_ID")),
		OwnerGuildID:         strings.TrimSpace(getenv("OWNER_GUILD_ID")),
		DiscordClientID:      strings.TrimSpace(getenv("DISCORD_CLIENT_ID")),
		DiscordClientSecret:  strings.TrimSpace(getenv("DISCORD_CLIENT_SECRET")),
		DiscordRedirectURL:   strings.TrimSpace(getenv("DISCORD_REDIRECT_URL")),
		SessionSecret:        getenv("SESSION_SECRET"),
		Prefix:               strings.TrimSpace(getenv("COMMAND_PREFIX")),
		DashboardAddr:        strings.TrimSpace(getenv("DASHBOARD_ADDR")),
		SQLitePath:           strings.TrimSpace(getenv("SQLITE_PATH")),
		ApplicationChannelID: ApplicationChannelID,
	}
	required := []struct{ key, value string }{
		{"DISCORD_TOKEN", cfg.DiscordToken},
		{"OWNER_DISCORD_ID", cfg.OwnerDiscordID},
		{"OWNER_GUILD_ID", cfg.OwnerGuildID},
		{"DISCORD_CLIENT_ID", cfg.DiscordClientID},
		{"DISCORD_CLIENT_SECRET", cfg.DiscordClientSecret},
		{"DISCORD_REDIRECT_URL", cfg.DiscordRedirectURL},
		{"SESSION_SECRET", cfg.SessionSecret},
	}
	for _, item := range required {
		if item.value == "" {
			return Config{}, fmt.Errorf("required environment variable %s is missing", item.key)
		}
	}
	if strings.Contains(strings.ToLower(cfg.DiscordToken), "your_") || strings.Contains(strings.ToLower(cfg.DiscordToken), "placeholder") {
		return Config{}, fmt.Errorf("DISCORD_TOKEN must contain a runtime token, not a placeholder")
	}
	for _, item := range []struct{ key, value string }{
		{"OWNER_DISCORD_ID", cfg.OwnerDiscordID},
		{"OWNER_GUILD_ID", cfg.OwnerGuildID},
		{"DISCORD_CLIENT_ID", cfg.DiscordClientID},
	} {
		if !discordIDPattern.MatchString(item.value) {
			return Config{}, fmt.Errorf("%s must be a numeric Discord snowflake", item.key)
		}
	}
	if len(cfg.SessionSecret) < 32 {
		return Config{}, fmt.Errorf("SESSION_SECRET must contain at least 32 characters")
	}
	redirect, err := url.ParseRequestURI(cfg.DiscordRedirectURL)
	if err != nil || redirect.Host == "" || (redirect.Scheme != "https" && !(redirect.Scheme == "http" && (redirect.Hostname() == "localhost" || redirect.Hostname() == "127.0.0.1"))) {
		return Config{}, fmt.Errorf("DISCORD_REDIRECT_URL must be HTTPS (HTTP is allowed only for localhost development)")
	}
	if cfg.Prefix == "" {
		cfg.Prefix = "!"
	}
	if cfg.DashboardAddr == "" {
		cfg.DashboardAddr = "127.0.0.1:8080"
	}
	if cfg.SQLitePath == "" {
		cfg.SQLitePath = "data/programmingbot.db"
	}
	return cfg, nil
}
