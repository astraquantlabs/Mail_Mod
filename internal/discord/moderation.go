package discord

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/astraquantlabs/Program_bot-/internal/moderation"
	"github.com/bwmarrin/discordgo"
)

func RegisterModerationCommands(r *Registry, ownerID string, caseService *moderation.Service) error {
	if caseService == nil {
		return fmt.Errorf("moderation case service is required")
	}

	commands := []Command{
		{
			Name: "kick", Description: "Remove a member and record the moderation case.",
			Usage: "!kick @member [reason]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionKickMembers,
			Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
				return executeMemberAction(ctx, s, m, args, ownerID, caseService, moderation.KindKick,
					func(targetID, reason string) error {
						return s.GuildMemberDeleteWithReason(m.GuildID, targetID, reason)
					})
			},
		},
		{
			Name: "ban", Description: "Ban a member and record the moderation case.",
			Usage: "!ban @member [reason]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionBanMembers,
			Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
				return executeMemberAction(ctx, s, m, args, ownerID, caseService, moderation.KindBan,
					func(targetID, reason string) error {
						return s.GuildBanCreateWithReason(m.GuildID, targetID, reason, 0)
					})
			},
		},
		{
			Name: "timeout", Description: "Temporarily timeout a member and record the case.",
			Usage: "!timeout @member <duration> <reason>", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionModerateMembers,
			Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
				if len(args) < 3 {
					_, err := s.ChannelMessageSend(m.ChannelID, "Usage: !timeout @member <duration> <reason> (1m to 28d).")
					return err
				}
				duration, reason, err := parseTimeoutArgs(args[1:])
				if err != nil {
					_, sendErr := s.ChannelMessageSend(m.ChannelID, "Invalid timeout. Use a duration from 1m to 28d and provide a reason.")
					return sendErr
				}
				return executeMemberAction(ctx, s, m, append([]string{args[0]}, strings.Fields(reason)...), ownerID, caseService, moderation.KindTimeout,
					func(targetID, reason string) error {
						until := time.Now().Add(duration)
						return s.GuildMemberTimeout(m.GuildID, targetID, &until)
					})
			},
		},
		{
			Name: "unban", Description: "Remove a guild ban and record the moderation case.",
			Usage: "!unban <user ID> [reason]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionBanMembers,
			Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
				return executeMemberAction(ctx, s, m, args, ownerID, caseService, moderation.KindUnban,
					func(targetID, _ string) error {
						return s.GuildBanDelete(m.GuildID, targetID)
					})
			},
		},
		{
			Name: "purge", Aliases: []string{"clear"},
			Description: "Bulk-delete recent messages in this channel.",
			Usage:       "!purge [2-100]", Category: "Moderation",
			StaffOnly: true, RequiredPermission: discordgo.PermissionManageMessages,
			Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
				limit := 50
				if len(args) > 0 {
					value, err := strconv.Atoi(args[0])
					if err != nil || value < 2 || value > 100 {
						_, sendErr := s.ChannelMessageSend(m.ChannelID, "Choose a message count from 2 to 100.")
						return sendErr
					}
					limit = value
				}
				messages, err := s.ChannelMessages(m.ChannelID, limit, "", "", "")
				if err != nil {
					return err
				}
				ids := make([]string, 0, len(messages))
				for _, message := range messages {
					if time.Since(message.Timestamp) < 14*24*time.Hour {
						ids = append(ids, message.ID)
					}
				}
				if len(ids) == 0 {
					_, err := s.ChannelMessageSend(m.ChannelID, "No eligible recent messages were found.")
					return err
				}
				if len(ids) == 1 {
					err = s.ChannelMessageDelete(m.ChannelID, ids[0])
				} else {
					err = s.ChannelMessagesBulkDelete(m.ChannelID, ids)
				}
				if err != nil {
					return err
				}
				_, err = s.ChannelMessageSend(m.ChannelID, fmt.Sprintf("Deleted %d recent messages.", len(ids)))
				return err
			},
		},
	}

	for _, command := range commands {
		if err := r.Register(command); err != nil {
			return err
		}
	}
	return nil
}

func executeMemberAction(
	ctx context.Context,
	session *discordgo.Session,
	message *discordgo.MessageCreate,
	args []string,
	ownerID string,
	caseService *moderation.Service,
	kind moderation.Kind,
	action func(string, string) error,
) error {
	if len(args) < 1 {
		_, err := session.ChannelMessageSend(message.ChannelID, "Provide a member mention or ID and an optional reason.")
		return err
	}
	targetID := cleanDiscordID(args[0])
	if !validSnowflake(targetID) {
		_, err := session.ChannelMessageSend(message.ChannelID, "Provide a valid member mention or ID.")
		return err
	}
	if targetID == ownerID || targetID == message.Author.ID ||
		(session.State != nil && session.State.User != nil && targetID == session.State.User.ID) {
		_, err := session.ChannelMessageSend(message.ChannelID, "That member cannot be targeted by this command.")
		return err
	}

	reason := "No reason provided"
	if len(args) > 1 {
		reason = strings.TrimSpace(strings.Join(args[1:], " "))
	}
	if reason == "" {
		reason = "No reason provided"
	}
	if utf8.RuneCountInString(reason) > 512 {
		runes := []rune(reason)
		reason = string(runes[:512])
	}

	item, err := caseService.Create(ctx, moderation.CreateInput{
		GuildID: message.GuildID, ActorUserID: message.Author.ID,
		TargetUserID: targetID, Kind: kind, Reason: reason,
	})
	if err != nil {
		_, sendErr := session.ChannelMessageSend(message.ChannelID, "The moderation case could not be recorded; no action was taken.")
		if sendErr != nil {
			return fmt.Errorf("create moderation case: %v; notify moderator: %w", err, sendErr)
		}
		return nil
	}

	if err := action(targetID, reason); err != nil {
		if statusErr := caseService.UpdateStatus(ctx, message.GuildID, item.ID, moderation.StatusFailed); statusErr != nil {
			return fmt.Errorf("%s failed: %v; case #%s status update failed: %w", kind, err, item.ID, statusErr)
		}
		_, sendErr := session.ChannelMessageSend(message.ChannelID,
			fmt.Sprintf("%s failed. Case #%s was retained with failed status.", strings.ToUpper(string(kind[:1]))+string(kind[1:]), item.ID))
		if sendErr != nil {
			return fmt.Errorf("%s failed: %v; notify moderator: %w", kind, err, sendErr)
		}
		return nil
	}

	if err := caseService.UpdateStatus(ctx, message.GuildID, item.ID, moderation.StatusApplied); err != nil {
		_, sendErr := session.ChannelMessageSend(message.ChannelID,
			fmt.Sprintf("%s succeeded, but case #%s could not be marked applied. Contact the bot owner.", kind, item.ID))
		if sendErr != nil {
			return fmt.Errorf("%s succeeded but case status update failed: %v; notify moderator: %w", kind, err, sendErr)
		}
		return err
	}

	_, err = session.ChannelMessageSend(message.ChannelID,
		fmt.Sprintf("%s completed for <@%s>. Case #%s. Reason: %s",
			strings.ToUpper(string(kind[:1]))+string(kind[1:]), targetID, item.ID, reason))
	return err
}

func validSnowflake(value string) bool {
	if len(value) < 17 || len(value) > 20 {
		return false
	}
	for _, character := range value {
		if character < '0' || character > '9' {
			return false
		}
	}
	return true
}

func parseTimeoutArgs(args []string) (time.Duration, string, error) {
	if len(args) < 2 {
		return 0, "", fmt.Errorf("duration and reason are required")
	}
	durationText := strings.TrimSpace(args[0])
	var duration time.Duration
	if strings.HasSuffix(durationText, "d") {
		days, err := strconv.Atoi(strings.TrimSuffix(durationText, "d"))
		if err != nil || days < 1 || days > 28 {
			return 0, "", fmt.Errorf("timeout days must be between 1 and 28")
		}
		duration = time.Duration(days) * 24 * time.Hour
	} else {
		parsed, err := time.ParseDuration(durationText)
		if err != nil {
			return 0, "", fmt.Errorf("invalid timeout duration: %w", err)
		}
		duration = parsed
	}
	if duration < time.Minute || duration > 28*24*time.Hour {
		return 0, "", fmt.Errorf("timeout must be between 1 minute and 28 days")
	}
	reason := strings.TrimSpace(strings.Join(args[1:], " "))
	if reason == "" {
		return 0, "", fmt.Errorf("timeout reason is required")
	}
	return duration, reason, nil
}
