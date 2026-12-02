package discord

import (
	"context"
	"fmt"
	"strings"

	"github.com/astraquantlabs/Program_bot-/internal/applications"
	"github.com/bwmarrin/discordgo"
)

type InviteDependencies struct {
	Service              *applications.Service
	OwnerDiscordID       string
	ApplicationChannelID string
	DiscordApplicationID string
}

func RegisterInviteRequest(registry *Registry, deps InviteDependencies) error {
	if deps.Service == nil {
		return fmt.Errorf("invite application service is required")
	}
	return registry.Register(Command{
		Name:        "invite_request",
		Description: "Submit a server application for the bot.",
		Usage:       "!invite_request [server invite URL] [member count] [server ID]",
		Category:    "Owner server",
		Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, args []string) error {
			if len(args) != 3 {
				_, err := s.ChannelMessageSend(m.ChannelID, "Usage: !invite_request [server invite URL] [member count] [server ID]")
				return err
			}
			app, err := deps.Service.Submit(ctx, m.GuildID, m.Author.ID, args[0], args[1], args[2])
			if err != nil {
				_, sendErr := s.ChannelMessageSend(m.ChannelID, "Application rejected: "+err.Error())
				if sendErr != nil {
					return sendErr
				}
				return nil
			}
			embed := &discordgo.MessageEmbed{
				Title:       "New bot server application",
				Description: "A server has requested access to Programming Bot. Review the verified details before deciding.",
				Color:       0x5865F2,
				Fields: []*discordgo.MessageEmbedField{
					{Name: "Applicant", Value: "<@" + app.ApplicantDiscordID + "> (" + app.ApplicantDiscordID + ")", Inline: false},
					{Name: "Server", Value: app.TargetGuildName, Inline: true},
					{Name: "Server ID", Value: app.TargetGuildID, Inline: true},
					{Name: "Claimed members", Value: fmt.Sprint(app.ClaimedMemberCount), Inline: true},
					{Name: "Discord approximate members", Value: fmt.Sprint(app.VerifiedMemberCount), Inline: true},
					{Name: "Invite", Value: app.InviteURL, Inline: false},
					{Name: "Application ID", Value: app.ID, Inline: false},
				},
				Footer: &discordgo.MessageEmbedFooter{Text: "Only the configured global owner can accept or deny this application."},
			}
			components := []discordgo.MessageComponent{discordgo.ActionsRow{Components: []discordgo.MessageComponent{
				discordgo.Button{Label: "Accept", Style: discordgo.SuccessButton, CustomID: "pbapp:approve:" + app.ID},
				discordgo.Button{Label: "Deny", Style: discordgo.DangerButton, CustomID: "pbapp:deny:" + app.ID},
			}}}
			_, err = s.ChannelMessageSendComplex(deps.ApplicationChannelID, &discordgo.MessageSend{Embeds: []*discordgo.MessageEmbed{embed}, Components: components})
			if err != nil {
				return fmt.Errorf("send application to owner channel: %w", err)
			}
			_, err = s.ChannelMessageSend(m.ChannelID, "Your application was submitted for owner review. Reference: "+app.ID)
			return err
		},
	})
}

func HandleApplicationInteraction(s *discordgo.Session, i *discordgo.InteractionCreate, deps InviteDependencies) {
	if i == nil || i.Type != discordgo.InteractionMessageComponent || deps.Service == nil {
		return
	}
	data := i.MessageComponentData()
	if !strings.HasPrefix(data.CustomID, "pbapp:") {
		return
	}
	parts := strings.Split(data.CustomID, ":")
	if len(parts) != 3 {
		return
	}
	actor := ""
	if i.Member != nil && i.Member.User != nil {
		actor = i.Member.User.ID
	} else if i.User != nil {
		actor = i.User.ID
	}
	if actor == "" || actor != deps.OwnerDiscordID {
		respondEphemeral(s, i, "Only the configured global owner can decide applications.")
		return
	}
	if parts[1] != "approve" && parts[1] != "deny" {
		respondEphemeral(s, i, "Unknown application action.")
		return
	}
	approve := parts[1] == "approve"
	app, err := deps.Service.Decide(context.Background(), actor, parts[2], approve)
	if err != nil {
		respondEphemeral(s, i, "This application could not be processed. It may already have been decided or expired.")
		return
	}
	message := "Application denied."
	if approve {
		installURL, urlErr := applications.InstallURLForGuild(deps.DiscordApplicationID, app.TargetGuildID)
		if urlErr != nil {
			respondEphemeral(s, i, "Application approved, but the installation link could not be generated.")
			return
		}
		message = "Application approved. Install the bot only in the approved server: " + installURL
	}
	respondEphemeral(s, i, message)
	if i.Message != nil {
		title := "Application denied"
		color := 0xED4245
		if approve {
			title = "Application approved"
			color = 0x57F287
		}
		embed := &discordgo.MessageEmbed{Title: title, Description: "Application " + app.ID + " for server " + app.TargetGuildID + " was decided by the global owner.", Color: color}
		empty := []discordgo.MessageComponent{}
		_, _ = s.ChannelMessageEditComplex(&discordgo.MessageEdit{ID: i.Message.ID, Channel: i.ChannelID, Embeds: &[]*discordgo.MessageEmbed{embed}, Components: &empty})
	}
}
func respondEphemeral(s *discordgo.Session, i *discordgo.InteractionCreate, message string) {
	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{Type: discordgo.InteractionResponseChannelMessageWithSource, Data: &discordgo.InteractionResponseData{Content: message, Flags: discordgo.MessageFlagsEphemeral}})
}
