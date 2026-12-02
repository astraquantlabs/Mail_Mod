package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/applications"
	"github.com/astraquantlabs/Program_bot-/internal/automod"
	"github.com/astraquantlabs/Program_bot-/internal/config"
	"github.com/astraquantlabs/Program_bot-/internal/dashboard"
	"github.com/astraquantlabs/Program_bot-/internal/discord"
	"github.com/astraquantlabs/Program_bot-/internal/moderation"
	"github.com/astraquantlabs/Program_bot-/internal/redisstore"
	"github.com/astraquantlabs/Program_bot-/internal/storage"
	"github.com/bwmarrin/discordgo"
)

func main() {
	bootstrapLogger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	cfg, err := config.Load()
	if err != nil {
		bootstrapLogger.Error("configuration rejected", "error", err)
		os.Exit(1)
	}
	logLevel := slog.LevelInfo
	switch strings.ToLower(cfg.LogLevel) {
	case "debug":
		logLevel = slog.LevelDebug
	case "warn":
		logLevel = slog.LevelWarn
	case "error":
		logLevel = slog.LevelError
	}
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: logLevel}))
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := storage.OpenPostgres(ctx, cfg.SupabaseDBURL)
	if err != nil {
		logger.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	var redisClient *redisstore.Client
	if cfg.RedisURL != "" {
		redisClient, err = redisstore.New(ctx, cfg.RedisURL)
		if err != nil {
			logger.Error("Redis connection failed", "error", err)
			os.Exit(1)
		}
		defer redisClient.Close()
		logger.Info("Redis connected")
	}

	autoMod := automod.NewProcessor(db, db, automod.NewWindowTracker(8192, 10*time.Second, 20))
	auth := dashboard.NewSupabaseAuth(dashboard.AuthConfig{
		SupabaseURL: cfg.SupabaseURL, PublishableKey: cfg.SupabasePublishableKey,
		PublicBaseURL: cfg.PublicBaseURL, CookieName: cfg.SessionCookieName,
		CookieSecure: cfg.SessionCookieSecure, SessionSecret: cfg.SessionSecret,
		OwnerDiscordID: cfg.OwnerDiscordID, CSRFSecret: cfg.CSRFSecret,
		AllowedOrigins: cfg.AllowedOrigins,
	})
	supabaseREST := dashboard.NewSupabaseREST(cfg.SupabaseURL, cfg.SupabasePublishableKey)
	dashboardHandler := dashboard.New(auth, db, db, supabaseREST, db, supabaseREST).Handler()
	mux := http.NewServeMux()
	mux.Handle("/", dashboardHandler)
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprintln(w, "ok")
	})
	mux.HandleFunc("/readyz", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		checkCtx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := db.Ping(checkCtx); err != nil {
			http.Error(w, "postgres unavailable", http.StatusServiceUnavailable)
			return
		}
		if redisClient != nil {
			if err := redisClient.Ping(checkCtx); err != nil {
				http.Error(w, "redis unavailable", http.StatusServiceUnavailable)
				return
			}
		}
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprintln(w, "ready")
	})
	readTimeout, _ := time.ParseDuration(cfg.HTTPReadTimeout)
	writeTimeout, _ := time.ParseDuration(cfg.HTTPWriteTimeout)
	idleTimeout, _ := time.ParseDuration(cfg.HTTPIdleTimeout)
	web := &http.Server{
		Addr: cfg.DashboardAddr, Handler: mux,
		ReadHeaderTimeout: readTimeout, ReadTimeout: readTimeout,
		WriteTimeout: writeTimeout, IdleTimeout: idleTimeout,
	}
	go func() {
		logger.Info("dashboard HTTP server starting", "address", cfg.DashboardAddr)
		if err := web.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("dashboard server failed", "error", err)
			stop()
		}
	}()

	session, err := discord.NewSession(cfg.DiscordToken)
	if err != nil {
		logger.Error("Discord session initialization failed", "error", err)
		os.Exit(1)
	}
	registry := discord.NewRegistry(cfg.CommandPrefix)
	if err := discord.RegisterCoreCommands(registry); err != nil {
		logger.Error("command registration failed", "error", err)
		os.Exit(1)
	}
	if err := discord.RegisterProgrammingCommands(registry); err != nil {
		logger.Error("programming command registration failed", "error", err)
		os.Exit(1)
	}
	if err := discord.RegisterCommunityCommands(registry); err != nil {
		logger.Error("community command registration failed", "error", err)
		os.Exit(1)
	}
	caseService := moderation.NewService(db)
	if err := discord.RegisterModerationCommands(registry, cfg.OwnerDiscordID, caseService); err != nil {
		logger.Error("moderation command registration failed", "error", err)
		os.Exit(1)
	}
	if err := discord.RegisterCaseCommands(registry, caseService); err != nil {
		logger.Error("moderation case command registration failed", "error", err)
		os.Exit(1)
	}
	inviteService := applications.NewService(db, applications.NewHTTPInviteVerifier(cfg.DiscordToken), cfg.OwnerDiscordID, cfg.OwnerGuildID)
	inviteDeps := discord.InviteDependencies{
		Service: inviteService, OwnerDiscordID: cfg.OwnerDiscordID,
		ApplicationChannelID: cfg.ApplicationChannelID, DiscordApplicationID: cfg.DiscordApplicationID,
	}
	if err := discord.RegisterInviteRequest(registry, inviteDeps); err != nil {
		logger.Error("invite command registration failed", "error", err)
		os.Exit(1)
	}
	session.AddHandler(func(s *discordgo.Session, i *discordgo.InteractionCreate) {
		discord.HandleApplicationInteraction(s, i, inviteDeps)
	})
	session.AddHandler(func(s *discordgo.Session, m *discordgo.MessageCreate) {
		if m == nil || m.Author == nil || m.Author.Bot || m.GuildID == "" {
			return
		}
		approved, lookupErr := db.IsGuildApproved(ctx, m.GuildID)
		if lookupErr != nil || !approved {
			return
		}

		var roleIDs []string
		if m.Member != nil {
			roleIDs = m.Member.Roles
		}
		mentionCount := len(m.Mentions) + len(m.MentionRoles)
		lowerContent := strings.ToLower(m.Content)
		if strings.Contains(lowerContent, "@everyone") || strings.Contains(lowerContent, "@here") {
			mentionCount++
		}
		hasInviteLink := strings.Contains(lowerContent, "discord.gg/") || strings.Contains(lowerContent, "discord.com/invite/")
		result, autoModErr := autoMod.Process(ctx, automod.Event{
			GuildID: m.GuildID, UserID: m.Author.ID, ChannelID: m.ChannelID,
			RoleIDs: roleIDs, Content: m.Content, MentionCount: mentionCount,
			HasInviteLink: hasInviteLink,
		})
		if autoModErr != nil {
			logger.Warn("AutoMod processing or audit failed; no punitive action was taken", "guild_id", m.GuildID, "user_id", m.Author.ID, "error", autoModErr)
		} else if len(result.Findings) > 0 {
			logger.Warn("AutoMod review finding", "guild_id", result.GuildID, "user_id", result.UserID, "risk_score", result.RiskScore, "decision", result.Decision, "findings", result.Findings)
		}

		if err := registry.HandleMessage(discord.WithOwnerID(ctx, cfg.OwnerDiscordID), s, m); err != nil {
			logger.Warn("command handler failed", "error", err)
		}
	})
	policy := discord.GuildPolicy{Store: db, Client: discord.SessionGuildClient{Session: session}}
	session.AddHandler(func(s *discordgo.Session, g *discordgo.GuildCreate) {
		if g == nil || g.Guild == nil {
			return
		}
		if err := policy.HandleGuildJoin(ctx, g.ID); err != nil {
			logger.Warn("guild rejected by allowlist", "guild_id", g.ID, "error", err)
			return
		}
		approved, err := db.IsGuildApproved(ctx, g.ID)
		if err == nil && approved {
			if err := db.MarkGuildInstalled(ctx, g.ID, g.Name); err != nil {
				logger.Warn("could not mark approved guild installed", "guild_id", g.ID, "error", err)
			}
		}
	})
	session.AddHandler(func(s *discordgo.Session, g *discordgo.GuildDelete) {
		if g == nil || g.ID == "" || g.Unavailable {
			return
		}
		if err := db.MarkGuildUninstalled(ctx, g.ID); err != nil {
			logger.Warn("could not mark removed guild uninstalled", "guild_id", g.ID, "error", err)
		}
	})
	if err := session.Open(); err != nil {
		logger.Error("Discord gateway connection failed", "error", err)
		os.Exit(1)
	}
	defer session.Close()
	logger.Info("Programming Bot connected", "guilds", len(session.State.Guilds))
	<-ctx.Done()
	shutdownDuration, durationErr := time.ParseDuration(cfg.ShutdownTimeout)
	if durationErr != nil || shutdownDuration <= 0 {
		shutdownDuration = 15 * time.Second
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownDuration)
	defer cancel()
	if err := web.Shutdown(shutdownCtx); err != nil {
		logger.Warn("dashboard shutdown was not clean", "error", err)
	}
	logger.Info("shutdown complete")
}
