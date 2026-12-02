package applications

import (
	"context"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/storage"
)

type InviteDetails struct {
	Code               string
	GuildID            string
	GuildName          string
	ApproximateMembers int
}

type InviteVerifier interface {
	Resolve(context.Context, string) (InviteDetails, error)
}

type Repository interface {
	CreateApplication(context.Context, storage.Application) (storage.Application, error)
	DecideApplication(context.Context, string, string, bool) (storage.Application, error)
}

type Service struct {
	repo           Repository
	verifier       InviteVerifier
	ownerDiscordID string
	ownerGuildID   string
}

func NewService(repo Repository, verifier InviteVerifier, ownerDiscordID, ownerGuildID string) *Service {
	return &Service{repo: repo, verifier: verifier, ownerDiscordID: ownerDiscordID, ownerGuildID: ownerGuildID}
}

func (s *Service) Submit(ctx context.Context, commandGuildID, applicantDiscordID, inviteURL, claimedCountRaw, targetGuildID string) (storage.Application, error) {
	if commandGuildID != s.ownerGuildID {
		return storage.Application{}, fmt.Errorf("this command is only available in the official owner server")
	}
	if !validSnowflake(applicantDiscordID) || !validSnowflake(targetGuildID) {
		return storage.Application{}, fmt.Errorf("invalid Discord user or server ID")
	}
	claimed, err := strconv.Atoi(claimedCountRaw)
	if err != nil || claimed < 0 || claimed > 100000000 {
		return storage.Application{}, fmt.Errorf("member count must be a non-negative whole number")
	}
	if err := validateInviteURL(inviteURL); err != nil {
		return storage.Application{}, err
	}
	details, err := s.verifier.Resolve(ctx, inviteURL)
	if err != nil {
		return storage.Application{}, fmt.Errorf("could not verify Discord invite: %w", err)
	}
	if details.GuildID != targetGuildID {
		return storage.Application{}, fmt.Errorf("the invite belongs to server %s, not the supplied server ID", details.GuildID)
	}
	return s.repo.CreateApplication(ctx, storage.Application{
		ApplicantDiscordID: applicantDiscordID, InviteURL: inviteURL,
		TargetGuildID: targetGuildID, TargetGuildName: details.GuildName,
		ClaimedMemberCount: claimed, VerifiedMemberCount: details.ApproximateMembers,
	})
}

func (s *Service) Decide(ctx context.Context, actorDiscordID, applicationID string, approve bool) (storage.Application, error) {
	if actorDiscordID == "" || actorDiscordID != s.ownerDiscordID {
		return storage.Application{}, fmt.Errorf("only the configured global owner may decide applications")
	}
	return s.repo.DecideApplication(ctx, applicationID, actorDiscordID, approve)
}

func InstallURLForGuild(discordApplicationID, guildID string) (string, error) {
	if !validSnowflake(discordApplicationID) || !validSnowflake(guildID) {
		return "", fmt.Errorf("invalid Discord application or guild ID")
	}
	q := url.Values{}
	q.Set("client_id", discordApplicationID)
	q.Set("scope", "bot applications.commands")
	q.Set("guild_id", guildID)
	q.Set("disable_guild_select", "true")
	q.Set("permissions", "1102464543958")
	return "https://discord.com/oauth2/authorize?" + q.Encode(), nil
}

func validateInviteURL(raw string) error {
	u, err := url.ParseRequestURI(raw)
	if err != nil {
		return fmt.Errorf("provide a valid Discord invite URL")
	}
	host := strings.ToLower(u.Hostname())
	if u.Scheme != "https" || u.User != nil || u.Port() != "" || u.Fragment != "" || (host != "discord.gg" && host != "discord.com" && host != "www.discord.com") {
		return fmt.Errorf("invite must use a valid HTTPS Discord invite URL")
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if host == "discord.gg" && (len(parts) != 1 || parts[0] == "") {
		return fmt.Errorf("Discord invite code is missing or malformed")
	}
	if host != "discord.gg" && (len(parts) != 2 || parts[0] != "invite" || parts[1] == "") {
		return fmt.Errorf("Discord invite URL path is invalid")
	}
	if len(parts[len(parts)-1]) > 128 {
		return fmt.Errorf("invite code is too long")
	}
	return nil
}

func validSnowflake(value string) bool {
	if len(value) < 17 || len(value) > 20 {
		return false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func IsExpired(expiresAt time.Time) bool {
	return !expiresAt.IsZero() && time.Now().After(expiresAt)
}
