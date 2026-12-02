package main

import (
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/discord"
)

func TestRegisterProfileCommandsKeepsProgrammingFeaturesOutOfAutoModProfile(t *testing.T) {
	registry := discord.NewRegistry("!")
	if err := registerProfileCommands(registry, "automod"); err != nil {
		t.Fatalf("registerProfileCommands() error = %v", err)
	}
	if len(registry.Commands()) != 0 {
		t.Fatalf("AutoMod profile registered programming/community commands: %v", registry.Commands())
	}
}

func TestRegisterProfileCommandsRegistersProgrammingAndCommunityFeatures(t *testing.T) {
	registry := discord.NewRegistry("!")
	if err := registerProfileCommands(registry, "programming"); err != nil {
		t.Fatalf("registerProfileCommands() error = %v", err)
	}
	for _, name := range []string{"pypi", "pep", "poll"} {
		if _, ok := registry.Lookup(name); !ok {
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
