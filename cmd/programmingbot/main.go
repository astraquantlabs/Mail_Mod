package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/bwmarrin/discordgo"
	"github.com/astraquantlabs/Program_bot-/internal/config"
	"github.com/astraquantlabs/Program_bot-/internal/discord"
	"github.com/astraquantlabs/Program_bot-/internal/storage"
)

func main(){
	logger:=slog.New(slog.NewJSONHandler(os.Stdout,&slog.HandlerOptions{Level:slog.LevelInfo}))
	cfg,err:=config.Load();if err!=nil{logger.Error("configuration rejected","error",err);os.Exit(1)}
	ctx,stop:=signal.NotifyContext(context.Background(),os.Interrupt,syscall.SIGTERM);defer stop()
	db,err:=storage.OpenPostgres(ctx,cfg.SupabaseDatabaseURL);if err!=nil{logger.Error("database connection failed","error",err);os.Exit(1)};defer db.Close()
	session,err:=discord.NewSession(cfg.DiscordToken);if err!=nil{logger.Error("Discord session initialization failed","error",err);os.Exit(1)}
	registry:=discord.NewRegistry(cfg.CommandPrefix)
	if err:=discord.RegisterCoreCommands(registry);err!=nil{logger.Error("command registration failed","error",err);os.Exit(1)}
	session.AddHandler(func(s *discordgo.Session,m *discordgo.MessageCreate){
		if m==nil||m.GuildID==""{return}
		approved,lookupErr:=db.IsGuildApproved(ctx,m.GuildID)
		if lookupErr!=nil||!approved{return}
		if err:=registry.HandleMessage(discord.WithOwnerID(context.Background(),cfg.OwnerDiscordID),s,m);err!=nil{logger.Warn("command handler failed","error",err)}
	})
	policy:=discord.GuildPolicy{Store:db,Client:discord.SessionGuildClient{Session:session}}
	session.AddHandler(func(s *discordgo.Session,g *discordgo.GuildCreate){
		if g==nil||g.Guild==nil{return}
		if err:=policy.HandleGuildJoin(ctx,g.ID);err!=nil{logger.Warn("guild rejected by allowlist","guild_id",g.ID,"error",err)}
	})
	if err:=session.Open();err!=nil{logger.Error("Discord gateway connection failed","error",err);os.Exit(1)}
	defer session.Close()
	logger.Info("Programming Bot connected","guilds",len(session.State.Guilds))
	<-ctx.Done()
	logger.Info("shutdown signal received")
}
