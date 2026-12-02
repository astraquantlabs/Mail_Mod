package discord

import (
	"context"
	"fmt"
	"strings"

	"github.com/bwmarrin/discordgo"
)

func RegisterCommunityCommands(r *Registry) error {
	return r.Register(Command{Name: "poll", Description: "Create a reaction poll with two to five options.", Usage: "!poll Question | Option 1 | Option 2", Category: "Community", Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
		raw := rawCommandArgs(m.Content)
		parts := strings.Split(raw, "|")
		if len(parts) < 3 || len(parts) > 6 {
			_, err := s.ChannelMessageSend(m.ChannelID, "Usage: !poll Question | Option 1 | Option 2 (up to five options)")
			return err
		}
		question := strings.TrimSpace(parts[0])
		if question == "" {
			_, err := s.ChannelMessageSend(m.ChannelID, "Poll question cannot be empty.")
			return err
		}
		reactions := []string{"1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"}
		fields := make([]*discordgo.MessageEmbedField, 0, len(parts)-1)
		for index, option := range parts[1:] {
			option = strings.TrimSpace(option)
			if option == "" {
				_, err := s.ChannelMessageSend(m.ChannelID, "Poll options cannot be empty.")
				return err
			}
			fields = append(fields, &discordgo.MessageEmbedField{Name: reactions[index], Value: option, Inline: false})
		}
		embed := &discordgo.MessageEmbed{Title: question, Description: fmt.Sprintf("Poll created by %s", m.Author.Username), Color: 0x5865F2, Fields: fields}
		msg, err := s.ChannelMessageSendEmbed(m.ChannelID, embed)
		if err != nil {
			return err
		}
		for _, reaction := range reactions[:len(fields)] {
			if err := s.MessageReactionAdd(m.ChannelID, msg.ID, reaction); err != nil {
				return err
			}
		}
		return nil
	}})
}
