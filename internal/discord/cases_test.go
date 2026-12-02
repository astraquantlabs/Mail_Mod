package discord

import (
	"context"
	"strings"
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/moderation"
	"github.com/bwmarrin/discordgo"
)

type caseCommandRepository struct{}

func (caseCommandRepository) CreateCase(_ context.Context, item moderation.Case) (moderation.Case, error) {
	return item, nil
}

func (caseCommandRepository) ListCases(context.Context, string, string, int) ([]moderation.Case, error) {
	return nil, nil
}

func (caseCommandRepository) UpdateCaseStatus(context.Context, string, string, moderation.Status) error {
	return nil
}

func TestRegisterCaseCommandsRegistersStaffOnlyCommands(t *testing.T) {
	registry := NewRegistry("!")
	service := moderation.NewService(caseCommandRepository{})
	if err := RegisterCaseCommands(registry, service); err != nil {
		t.Fatalf("RegisterCaseCommands returned error: %v", err)
	}

	for _, name := range []string{"warn", "note", "cases", "infractions"} {
		command, ok := registry.commands[name]
		if !ok {
			t.Fatalf("expected %q to be registered", name)
		}
		if !command.StaffOnly || command.RequiredPermission != discordgo.PermissionManageMessages {
			t.Fatalf("%q must require staff access and Manage Messages", name)
		}
	}
}

func TestRegisterCaseCommandsRequiresService(t *testing.T) {
	if err := RegisterCaseCommands(NewRegistry("!"), nil); err == nil {
		t.Fatal("expected nil service to be rejected")
	}
}

func TestRegisterModerationCommandsRequiresCaseService(t *testing.T) {
	if err := RegisterModerationCommands(NewRegistry("!"), "12345678901234567", nil); err == nil {
		t.Fatal("expected nil case service to be rejected")
	}
}

func TestRegisterModerationCommandsRegistersProtectedActions(t *testing.T) {
	registry := NewRegistry("!")
	service := moderation.NewService(caseCommandRepository{})
	if err := RegisterModerationCommands(registry, "12345678901234567", service); err != nil {
		t.Fatalf("RegisterModerationCommands returned error: %v", err)
	}

	for _, name := range []string{"kick", "ban", "purge", "clear"} {
		command, ok := registry.commands[name]
		if !ok {
			t.Fatalf("expected %q to be registered", name)
		}
		if !command.StaffOnly || command.RequiredPermission == 0 {
			t.Fatalf("%q must require a specific Discord permission", name)
		}
	}
}

func TestBuildCaseHistoryEmbedKeepsCaseDetailsInPrivatePayload(t *testing.T) {
	items := []moderation.Case{{
		ID: "42", Kind: moderation.KindNote, Status: moderation.StatusRecorded,
		TargetUserID: "32345678901234567", ActorUserID: "22345678901234567",
		Reason: "internal staff context",
	}}
	embed := buildCaseHistoryEmbed(items, "")
	if embed == nil || len(embed.Fields) != 1 {
		t.Fatalf("expected one case field, got %#v", embed)
	}
	if !strings.Contains(embed.Fields[0].Value, "internal staff context") {
		t.Fatal("case reason missing from private history payload")
	}
	if !strings.Contains(embed.Fields[0].Value, "Moderator:") {
		t.Fatal("moderator attribution missing from case history")
	}
	if strings.Contains(embed.Fields[0].Value, `\n`) {
		t.Fatal("case history must use actual line breaks, not literal backslash-n text")
	}
	if !strings.Contains(embed.Fields[0].Value, "\nModerator:") {
		t.Fatal("case history fields must be separated by line breaks")
	}
}
