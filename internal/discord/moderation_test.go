package discord

import (
	"testing"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/moderation"
)

func TestParseTimeoutArgsRequiresBoundedDurationAndReason(t *testing.T) {
	tests := []struct {
		name string
		args []string
		want time.Duration
		ok   bool
	}{
		{name: "valid minutes", args: []string{"10m", "spam"}, want: 10 * time.Minute, ok: true},
		{name: "valid maximum", args: []string{"28d", "spam"}, want: 28 * 24 * time.Hour, ok: true},
		{name: "missing reason", args: []string{"10m"}, ok: false},
		{name: "too short", args: []string{"30s", "spam"}, ok: false},
		{name: "too long", args: []string{"29d", "spam"}, ok: false},
		{name: "invalid duration", args: []string{"forever", "spam"}, ok: false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, reason, err := parseTimeoutArgs(test.args)
			if test.ok {
				if err != nil || got != test.want || reason != "spam" {
					t.Fatalf("parseTimeoutArgs() = (%s, %q, %v)", got, reason, err)
				}
				return
			}
			if err == nil {
				t.Fatal("expected invalid timeout arguments to be rejected")
			}
		})
	}
}

func TestRegisterModerationCommandsIncludesTimeoutAndUnban(t *testing.T) {
	registry := NewRegistry("!")
	service := moderation.NewService(caseCommandRepository{})
	if err := RegisterModerationCommands(registry, "12345678901234567", service); err != nil {
		t.Fatalf("RegisterModerationCommands returned error: %v", err)
	}
	for _, name := range []string{"timeout", "unban"} {
		command, ok := registry.commands[name]
		if !ok {
			t.Fatalf("expected %q to be registered", name)
		}
		if !command.StaffOnly || command.RequiredPermission == 0 {
			t.Fatalf("%q must require a specific Discord permission", name)
		}
	}
}
