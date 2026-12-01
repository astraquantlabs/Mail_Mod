package storage

import "context"

// GuildAuthorizer is the persistent authorization contract consumed by the
// Discord gateway policy.
type GuildAuthorizer interface {
	IsGuildApproved(ctx context.Context, guildID string) (bool, error)
}
