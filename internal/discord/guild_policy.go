package discord

import (
	"context"
	"fmt"
)

type GuildAuthorizationStore interface {
	IsGuildApproved(ctx context.Context, guildID string) (bool, error)
}

type GuildClient interface {
	LeaveGuild(ctx context.Context, guildID string) error
}

type GuildPolicy struct {
	Store  GuildAuthorizationStore
	Client GuildClient
}

// HandleGuildJoin keeps approved guilds and leaves all others. If authorization
// storage is unavailable, the policy fails closed and attempts to leave.
func (p GuildPolicy) HandleGuildJoin(ctx context.Context, guildID string) error {
	if p.Store == nil || p.Client == nil {
		return fmt.Errorf("guild policy dependencies are not configured")
	}
	approved, err := p.Store.IsGuildApproved(ctx, guildID)
	if err != nil {
		leaveErr := p.Client.LeaveGuild(ctx, guildID)
		if leaveErr != nil {
			return fmt.Errorf("guild authorization lookup failed: %v; leave attempt failed: %w", err, leaveErr)
		}
		return fmt.Errorf("guild authorization lookup failed; guild was rejected: %w", err)
	}
	if approved {
		return nil
	}
	if err := p.Client.LeaveGuild(ctx, guildID); err != nil {
		return fmt.Errorf("leave unapproved guild %s: %w", guildID, err)
	}
	return nil
}
