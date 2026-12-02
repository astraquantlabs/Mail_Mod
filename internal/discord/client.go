package discord

import (
	"context"
	"github.com/bwmarrin/discordgo"
)

type SessionGuildClient struct{ Session *discordgo.Session }

func (c SessionGuildClient) LeaveGuild(_ context.Context, guildID string) error {
	return c.Session.GuildLeave(guildID)
}
