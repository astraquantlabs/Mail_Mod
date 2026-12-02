package discord

import (
	"context"
	"fmt"
	"strings"

	"github.com/astraquantlabs/Program_bot-/internal/moderation"
	"github.com/bwmarrin/discordgo"
)

// RegisterCaseCommands adds durable warn/note/case-history commands. The
// moderation service persists every record before a success response is sent.
func RegisterCaseCommands(registry *Registry, service *moderation.Service) error {
	if service == nil {
		return fmt.Errorf("moderation case service is required")
	}

	commands := []Command{
		{
			Name: "warn", Description: "Record a formal warning for a member.",
			Usage: "!warn @member [reason]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionManageMessages,
			Handler: func(ctx context.Context, session *discordgo.Session, message *discordgo.MessageCreate, args []string) error {
				return createCaseCommand(ctx, session, message, args, service, moderation.KindWarn)
			},
		},
		{
			Name: "note", Description: "Add a private staff note to a member's history.",
			Usage: "!note @member [reason]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionManageMessages,
			Handler: func(ctx context.Context, session *discordgo.Session, message *discordgo.MessageCreate, args []string) error {
				return createCaseCommand(ctx, session, message, args, service, moderation.KindNote)
			},
		},
		{
			Name: "cases", Aliases: []string{"infractions"},
			Description: "View recent moderation cases for this server.",
			Usage:       "!cases [@member]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionManageMessages,
			Handler: func(ctx context.Context, session *discordgo.Session, message *discordgo.MessageCreate, args []string) error {
				if len(args) > 1 {
					_, err := session.ChannelMessageSend(message.ChannelID, "Usage: !cases [@member]")
					return err
				}
				targetID := ""
				if len(args) == 1 {
					targetID = cleanDiscordID(args[0])
					if !validSnowflake(targetID) {
						_, err := session.ChannelMessageSend(message.ChannelID, "Provide a valid member mention or ID.")
						return err
					}
				}
				items, err := service.List(ctx, message.GuildID, targetID, 10)
				if err != nil {
					return fmt.Errorf("load moderation cases: %w", err)
				}
				embed := buildCaseHistoryEmbed(items, targetID)
				dm, err := session.UserChannelCreate(message.Author.ID)
				if err != nil {
					_, sendErr := session.ChannelMessageSend(message.ChannelID, "I couldn't open a DM with you. Enable server-member DMs and try again; case details were not posted here.")
					return sendErr
				}
				if _, err := session.ChannelMessageSendEmbed(dm.ID, embed); err != nil {
					_, sendErr := session.ChannelMessageSend(message.ChannelID, "I couldn't deliver the case history by DM. Case details were not posted here.")
					return sendErr
				}
				_, err = session.ChannelMessageSend(message.ChannelID, "I sent the moderation case history to your DMs.")
				return err
			},
		},
	}

	for _, command := range commands {
		if err := registry.Register(command); err != nil {
			return err
		}
	}
	return nil
}

func createCaseCommand(
	ctx context.Context,
	session *discordgo.Session,
	message *discordgo.MessageCreate,
	args []string,
	service *moderation.Service,
	kind moderation.Kind,
) error {
	if len(args) < 2 {
		_, err := session.ChannelMessageSend(message.ChannelID, "Provide a member and a reason.")
		return err
	}
	targetID := cleanDiscordID(args[0])
	if !validSnowflake(targetID) {
		_, err := session.ChannelMessageSend(message.ChannelID, "Provide a valid member mention or ID.")
		return err
	}
	reason := strings.TrimSpace(strings.Join(args[1:], " "))
	item, err := service.Create(ctx, moderation.CreateInput{
		GuildID: message.GuildID, ActorUserID: message.Author.ID,
		TargetUserID: targetID, Kind: kind, Reason: reason,
	})
	if err != nil {
		_, sendErr := session.ChannelMessageSend(message.ChannelID, "Could not record the case: "+err.Error())
		return sendErr
	}
	label := "Warning"
	if kind == moderation.KindNote {
		label = "Staff note"
	}
	_, err = session.ChannelMessageSend(message.ChannelID,
		fmt.Sprintf("%s case #%s recorded for <@%s>.", label, item.ID, targetID))
	return err
}

func buildCaseHistoryEmbed(items []moderation.Case, targetID string) *discordgo.MessageEmbed {
	embed := &discordgo.MessageEmbed{
		Title: "Moderation case history", Color: 0x5865F2,
		Description: "Showing the latest 10 cases for this server.",
	}
	if targetID != "" {
		embed.Description = "Showing recent cases for <@" + targetID + ">."
	}
	for _, item := range items {
		reason := item.Reason
		runes := []rune(reason)
		if len(runes) > 900 {
			reason = string(runes[:900]) + "…"
		}
		embed.Fields = append(embed.Fields, &discordgo.MessageEmbedField{
			Name: "#" + item.ID + " · " + string(item.Kind) + " · " + string(item.Status),
			Value: fmt.Sprintf("Target: <@%s>\\nModerator: <@%s>\\nReason: %s\\nTime: %s",
				item.TargetUserID, item.ActorUserID, reason, item.CreatedAt.UTC().Format("2006-01-02 15:04 UTC")),
			Inline: false,
		})
	}
	if len(items) == 0 {
		embed.Description = "No moderation cases were found."
	}
	return embed
}
