package moderation

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"
)

type memoryRepository struct {
	created         []Case
	listed          []Case
	updatedStatuses []Status
}

func (r *memoryRepository) CreateCase(_ context.Context, item Case) (Case, error) {
	item.ID = "case-1"
	item.CreatedAt = time.Unix(1, 0).UTC()
	r.created = append(r.created, item)
	return item, nil
}

func (r *memoryRepository) ListCases(_ context.Context, guildID, targetID string, limit int) ([]Case, error) {
	if limit < 1 || limit > 100 {
		return nil, errors.New("invalid limit")
	}
	return r.listed, nil
}

func (r *memoryRepository) UpdateCaseStatus(_ context.Context, guildID, caseID string, status Status) error {
	r.updatedStatuses = append(r.updatedStatuses, status)
	return nil
}

func TestCreatePersistsNormalizedCase(t *testing.T) {
	repo := &memoryRepository{}
	service := NewService(repo)

	item, err := service.Create(context.Background(), CreateInput{
		GuildID: "12345678901234567", ActorUserID: "22345678901234567",
		TargetUserID: "32345678901234567", Kind: KindWarn,
		Reason: "  repeated spam  ",
	})
	if err != nil {
		t.Fatalf("Create returned error: %v", err)
	}
	if item.Reason != "repeated spam" {
		t.Fatalf("reason was not normalized: %q", item.Reason)
	}
	if item.Status != StatusRecorded {
		t.Fatalf("unexpected status: %q", item.Status)
	}
	if len(repo.created) != 1 {
		t.Fatalf("expected one persisted case, got %d", len(repo.created))
	}
}

func TestCreateRejectsInvalidInput(t *testing.T) {
	tests := []struct {
		name  string
		input CreateInput
	}{
		{name: "missing guild", input: CreateInput{ActorUserID: "22345678901234567", TargetUserID: "32345678901234567", Kind: KindWarn}},
		{name: "invalid actor", input: CreateInput{GuildID: "12345678901234567", ActorUserID: "actor", TargetUserID: "32345678901234567", Kind: KindWarn}},
		{name: "invalid target", input: CreateInput{GuildID: "12345678901234567", ActorUserID: "22345678901234567", TargetUserID: "target", Kind: KindWarn}},
		{name: "unsupported kind", input: CreateInput{GuildID: "12345678901234567", ActorUserID: "22345678901234567", TargetUserID: "32345678901234567", Kind: "delete-server"}},
		{name: "empty reason", input: CreateInput{GuildID: "12345678901234567", ActorUserID: "22345678901234567", TargetUserID: "32345678901234567", Kind: KindWarn, Reason: "  "}},
		{name: "oversized reason", input: CreateInput{GuildID: "12345678901234567", ActorUserID: "22345678901234567", TargetUserID: "32345678901234567", Kind: KindWarn, Reason: string(make([]byte, 513))}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			repo := &memoryRepository{}
			_, err := NewService(repo).Create(context.Background(), test.input)
			if err == nil {
				t.Fatal("expected invalid input to be rejected")
			}
			if len(repo.created) != 0 {
				t.Fatal("invalid case must not be persisted")
			}
		})
	}
}

func TestListValidatesGuildAndLimit(t *testing.T) {
	repo := &memoryRepository{}
	service := NewService(repo)
	if _, err := service.List(context.Background(), "", "", 10); err == nil {
		t.Fatal("missing guild must be rejected")
	}
	if _, err := service.List(context.Background(), "12345678901234567", "", 101); err == nil {
		t.Fatal("limit above 100 must be rejected")
	}
	if _, err := service.List(context.Background(), "12345678901234567", "", 0); err == nil {
		t.Fatal("zero limit must be rejected")
	}
}

func TestUpdateStatusPersistsValidTransition(t *testing.T) {
	repo := &memoryRepository{}
	service := NewService(repo)
	if err := service.UpdateStatus(context.Background(), "12345678901234567", "42", StatusApplied); err != nil {
		t.Fatalf("UpdateStatus returned error: %v", err)
	}
	if len(repo.updatedStatuses) != 1 || repo.updatedStatuses[0] != StatusApplied {
		t.Fatalf("status transition was not persisted: %#v", repo.updatedStatuses)
	}
}

func TestUpdateStatusRejectsInvalidTransitions(t *testing.T) {
	tests := []struct {
		name, caseID string
		status       Status
	}{
		{name: "non-numeric case ID", caseID: "case-1", status: StatusApplied},
		{name: "recorded is not a transition", caseID: "42", status: StatusRecorded},
		{name: "unknown status", caseID: "42", status: "deleted"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			repo := &memoryRepository{}
			err := NewService(repo).UpdateStatus(context.Background(), "12345678901234567", test.caseID, test.status)
			if err == nil {
				t.Fatal("expected invalid transition to be rejected")
			}
			if len(repo.updatedStatuses) != 0 {
				t.Fatal("invalid transition must not reach repository")
			}
		})
	}
}

func TestCreateAcceptsReasonWithinDatabaseCharacterLimit(t *testing.T) {
	repo := &memoryRepository{}
	reason := strings.Repeat("界", 512)
	_, err := NewService(repo).Create(context.Background(), CreateInput{
		GuildID: "12345678901234567", ActorUserID: "22345678901234567",
		TargetUserID: "32345678901234567", Kind: KindWarn, Reason: reason,
	})
	if err != nil {
		t.Fatalf("Create rejected a 512-character reason: %v", err)
	}
}
