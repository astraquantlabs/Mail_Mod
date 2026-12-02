package main

import (
	"context"
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/discord"
	"github.com/bwmarrin/discordgo"
)

func TestRegisterProfileCommandsKeepsProgrammingFeaturesOutOfAutoModProfile(t *testing.T) {
	registry := discord.NewRegistry("!")
	if err := registerProfileCommands(registry, "automod"); err != nil {
		t.Fatalf("registerProfileCommands() error = %v", err)
	}
	for _, name := range []string{"pypi", "pep", "poll"} {
		if err := registerProbe(registry, name); err != nil {
			t.Errorf("AutoMod profile unexpectedly registered %q: %v", name, err)
		}
	}
}

func TestRegisterProfileCommandsRegistersProgrammingAndCommunityFeatures(t *testing.T) {
	registry := discord.NewRegistry("!")
	if err := registerProfileCommands(registry, "programming"); err != nil {
		t.Fatalf("registerProfileCommands() error = %v", err)
	}
	for _, name := range []string{"pypi", "pep", "poll"} {
		if err := registerProbe(registry, name); err == nil {
			t.Errorf("programming profile did not register %q", name)
		}
	}
}

func TestRegisterProfileCommandsRejectsUnknownProfile(t *testing.T) {
	registry := discord.NewRegistry("!")
	if err := registerProfileCommands(registry, "unknown"); err == nil {
		t.Fatal("expected unknown deployment profile to be rejected")
	}
}

func registerProbe(registry *discord.Registry, name string) error {
	return registry.Register(discord.Command{
		Name: name,
		Handler: func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error {
			return nil
		},
	})
}
