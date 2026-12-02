package main

import (
	"fmt"

	"github.com/astraquantlabs/Program_bot-/internal/discord"
)

func registerProfileCommands(registry *discord.Registry, profile string) error {
	switch profile {
	case "programming":
		if err := discord.RegisterProgrammingCommands(registry); err != nil {
			return fmt.Errorf("register programming commands: %w", err)
		}
		if err := discord.RegisterCommunityCommands(registry); err != nil {
			return fmt.Errorf("register community commands: %w", err)
		}
		return nil
	case "automod":
		// Moderation and AutoMod processing are registered by the shared
		// startup path. Programming/community commands are intentionally absent.
		return nil
	default:
		return fmt.Errorf("unsupported deployment profile %q", profile)
	}
}
