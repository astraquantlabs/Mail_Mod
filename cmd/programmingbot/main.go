package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/applications"
	"github.com/astraquantlabs/Program_bot-/internal/config"
	"github.com/astraquantlabs/Program_bot-/internal/dashboard"
	"github.com/astraquantlabs/Program_bot-/internal/discord"
	"github.com/astraquantlabs/Program_bot-/internal/storage"
	"github.com/bwmarrin/discordgo"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	cfg, err := config.Load()
	if err != nil {
		logger.Error("configuration rejected", "error", err)
		os.Exit(1)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	db, err := storage.OpenPostgres(ctx, cfg.SupabaseDBURL)
	if err != nil {
		logger.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	defer db.Close()

	auth := dashboard.NewSupabaseAuth(dashboard.AuthConfig{
		SupabaseURL: cfg.SupabaseURL, PublishableKey: cfg.SupabasePublishableKey,
		PublicBaseURL: cfg.PublicBaseURL, CookieName: cfg.SessionCookieName,
		CookieSecure: cfg.SessionCookieSecure, SessionSecret: cfg.SessionSecret,
		OwnerDiscordID: cfg.OwnerDiscordID, CSRFSecret: cfg.CSRFSecret,
		AllowedOrigins: cfg.AllowedOrigins,
	})
	dashboardHandler := dashboard.New(auth, db, db, dashboard.NewSupabaseREST(cfg.SupabaseURL, cfg.SupabasePublishableKey), db).Handler()
	readTimeout, _ := time.ParseDuration(cfg.HTTPReadTimeout)
	writeTimeout, _ := time.ParseDuration(cfg.HTTPWriteTimeout)
	idleTimeout, _ := time.ParseDuration(cfg.HTTPIdleTimeout)
	web := &http.Server{
		Addr: cfg.DashboardAddr, Handler: dashboardHandler,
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
	if err := discord.RegisterModerationCommands(registry, cfg.OwnerDiscordID); err != nil {
		logger.Error("moderation command registration failed", "error", err)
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
		if m == nil || m.GuildID == "" {
			return
		}
		approved, lookupErr := db.IsGuildApproved(ctx, m.GuildID)
		if lookupErr != nil || !approved {
			return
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
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := web.Shutdown(shutdownCtx); err != nil {
		logger.Warn("dashboard shutdown was not clean", "error", err)
	}
	logger.Info("shutdown complete")
}
