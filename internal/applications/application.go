// Package applications models requests to authorize a Discord guild.
package applications

import (
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
)

type Status string

const (
	StatusPending  Status = "pending"
	StatusApproved Status = "approved"
	StatusDenied   Status = "denied"
	StatusExpired  Status = "expired"
)

var (
	ErrInvalidApplication = errors.New("invalid application")
	ErrAlreadyDecided     = errors.New("application has already been decided")
	ErrExpired            = errors.New("application has expired")
	ErrOwnerOnly          = errors.New("only the global owner may decide applications")
)

type Input struct {
	ApplicantID        string
	InviteURL          string
	TargetGuildID      string
	ClaimedMemberCount int
}

type Application struct {
	ID                 string
	ApplicantID        string
	InviteURL          string
	TargetGuildID      string
	ClaimedMemberCount int
	Status             Status
	DecidedBy          string
	DecidedAt          time.Time
	CreatedAt          time.Time
	ExpiresAt          time.Time
}

func NewApplication(input Input, now time.Time) (Application, error) {
	input.ApplicantID = strings.TrimSpace(input.ApplicantID)
	input.TargetGuildID = strings.TrimSpace(input.TargetGuildID)
	input.InviteURL = strings.TrimSpace(input.InviteURL)
	if !snowflake(input.ApplicantID) || !snowflake(input.TargetGuildID) || input.ClaimedMemberCount < 0 || input.ClaimedMemberCount > 100000000 {
		return Application{}, ErrInvalidApplication
	}
	u, err := url.ParseRequestURI(input.InviteURL)
	if err != nil || u.Scheme != "https" || !validInviteURLPath(strings.ToLower(u.Hostname()), u.Path) {
		return Application{}, fmt.Errorf("%w: invite must be a valid HTTPS Discord invite", ErrInvalidApplication)
	}
	if now.IsZero() {
		now = time.Now().UTC()
	} else {
		now = now.UTC()
	}
	return Application{
		ApplicantID: input.ApplicantID, InviteURL: input.InviteURL,
		TargetGuildID: input.TargetGuildID, ClaimedMemberCount: input.ClaimedMemberCount,
		Status: StatusPending, CreatedAt: now, ExpiresAt: now.Add(7 * 24 * time.Hour),
	}, nil
}

func (a *Application) Deny(actorID string, isGlobalOwner bool, now time.Time) error {
	if !isGlobalOwner {
		return ErrOwnerOnly
	}
	if a == nil || a.Status != StatusPending {
		return ErrAlreadyDecided
	}
	return a.DecideAt(actorID, true, now)
}

func (a *Application) DecideAt(actorID string, isGlobalOwner bool, now time.Time) error {
	if !isGlobalOwner {
		return ErrOwnerOnly
	}
	if a == nil || a.Status != StatusPending {
		return ErrAlreadyDecided
	}
	if strings.TrimSpace(actorID) == "" {
		return ErrInvalidApplication
	}
	if now.IsZero() {
		now = time.Now().UTC()
	} else {
		now = now.UTC()
	}
	if !now.Before(a.ExpiresAt) {
		a.Status = StatusExpired
		return ErrExpired
	}
	a.DecidedBy, a.DecidedAt, a.Status = actorID, now, StatusDenied
	return nil
}

func (a *Application) Approve(actorID string, isGlobalOwner bool, now time.Time) error {
	if err := a.DecideAt(actorID, isGlobalOwner, now); err != nil {
		return err
	}
	a.Status = StatusApproved
	return nil
}

func snowflake(value string) bool {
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

func validInviteURLPath(host, path string) bool {
	parts := strings.Split(strings.Trim(path, "/"), "/")
	if host == "discord.gg" {
		return len(parts) == 1 && parts[0] != ""
	}
	if host == "discord.com" || host == "www.discord.com" {
		return len(parts) == 2 && parts[0] == "invite" && parts[1] != ""
	}
	return false
}
