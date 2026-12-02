package moderation

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type Kind string

const (
	KindWarn    Kind = "warn"
	KindNote    Kind = "note"
	KindKick    Kind = "kick"
	KindBan     Kind = "ban"
	KindTimeout Kind = "timeout"
	KindUnban   Kind = "unban"
	KindAutoMod Kind = "automod"
)

type Status string

const (
	StatusRecorded Status = "recorded"
	StatusApplied  Status = "applied"
	StatusFailed   Status = "failed"
	StatusReversed Status = "reversed"
)

type Case struct {
	ID           string
	GuildID      string
	TargetUserID string
	ActorUserID  string
	Kind         Kind
	Reason       string
	Status       Status
	CreatedAt    time.Time
}

type CreateInput struct {
	GuildID      string
	TargetUserID string
	ActorUserID  string
	Kind         Kind
	Reason       string
}

type Repository interface {
	CreateCase(context.Context, Case) (Case, error)
	ListCases(context.Context, string, string, int) ([]Case, error)
	UpdateCaseStatus(context.Context, string, string, Status) error
}

type Service struct {
	repository Repository
}

func NewService(repository Repository) *Service {
	return &Service{repository: repository}
}

func (s *Service) Create(ctx context.Context, input CreateInput) (Case, error) {
	if s == nil || s.repository == nil {
		return Case{}, errors.New("moderation case repository is unavailable")
	}
	if !validSnowflake(input.GuildID) {
		return Case{}, errors.New("valid guild ID is required")
	}
	if !validSnowflake(input.ActorUserID) {
		return Case{}, errors.New("valid actor user ID is required")
	}
	if !validSnowflake(input.TargetUserID) {
		return Case{}, errors.New("valid target user ID is required")
	}
	switch input.Kind {
	case KindWarn, KindNote, KindKick, KindBan, KindTimeout, KindUnban, KindAutoMod:
	default:
		return Case{}, fmt.Errorf("unsupported moderation case kind %q", input.Kind)
	}
	reason := strings.TrimSpace(input.Reason)
	if reason == "" {
		return Case{}, errors.New("moderation case reason is required")
	}
	if utf8.RuneCountInString(reason) > 512 {
		return Case{}, errors.New("moderation case reason must not exceed 512 characters")
	}

	item := Case{
		GuildID: input.GuildID, ActorUserID: input.ActorUserID,
		TargetUserID: input.TargetUserID, Kind: input.Kind,
		Reason: reason, Status: StatusRecorded,
	}
	created, err := s.repository.CreateCase(ctx, item)
	if err != nil {
		return Case{}, fmt.Errorf("persist moderation case: %w", err)
	}
	return created, nil
}

func (s *Service) List(ctx context.Context, guildID, targetUserID string, limit int) ([]Case, error) {
	if s == nil || s.repository == nil {
		return nil, errors.New("moderation case repository is unavailable")
	}
	if !validSnowflake(guildID) {
		return nil, errors.New("valid guild ID is required")
	}
	if targetUserID != "" && !validSnowflake(targetUserID) {
		return nil, errors.New("valid target user ID is required")
	}
	if limit < 1 || limit > 100 {
		return nil, errors.New("case limit must be between 1 and 100")
	}
	items, err := s.repository.ListCases(ctx, guildID, targetUserID, limit)
	if err != nil {
		return nil, fmt.Errorf("list moderation cases: %w", err)
	}
	return items, nil
}

// UpdateStatus records the outcome of a Discord moderation action. The
// initial "recorded" state is intentionally not a valid transition target.
func (s *Service) UpdateStatus(ctx context.Context, guildID, caseID string, status Status) error {
	if s == nil || s.repository == nil {
		return errors.New("moderation case repository is unavailable")
	}
	if !validSnowflake(guildID) {
		return errors.New("valid guild ID is required")
	}
	id, err := strconv.ParseInt(caseID, 10, 64)
	if err != nil || id < 1 {
		return errors.New("valid positive moderation case ID is required")
	}
	switch status {
	case StatusApplied, StatusFailed, StatusReversed:
	default:
		return fmt.Errorf("unsupported moderation case status transition %q", status)
	}
	if err := s.repository.UpdateCaseStatus(ctx, guildID, caseID, status); err != nil {
		return fmt.Errorf("update moderation case status: %w", err)
	}
	return nil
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
