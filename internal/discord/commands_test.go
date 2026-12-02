package discord

import (
	"context"
	"testing"

	"github.com/bwmarrin/discordgo"
)

func TestRegistryRegistersNamesAndAliases(t *testing.T) {
	r := NewRegistry("!")
	handler := func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error { return nil }
	if err := r.Register(Command{Name: "Ping", Aliases: []string{"latency"}, Handler: handler}); err != nil {
		t.Fatal(err)
	}
	if _, ok := r.commands["ping"]; !ok {
		t.Fatal("normalized command name missing")
	}
	if _, ok := r.commands["latency"]; !ok {
		t.Fatal("alias missing")
	}
}
func TestRegistryRejectsDuplicateCommandAndAlias(t *testing.T) {
	r := NewRegistry("!")
	handler := func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error { return nil }
	if err := r.Register(Command{Name: "ping", Aliases: []string{"p"}, Handler: handler}); err != nil {
		t.Fatal(err)
	}
	if err := r.Register(Command{Name: "ping", Handler: handler}); err == nil {
		t.Fatal("duplicate command must fail")
	}
	if err := r.Register(Command{Name: "pong", Aliases: []string{"p"}, Handler: handler}); err == nil {
		t.Fatal("duplicate alias must fail")
	}
}
func TestRegistryRequiresHandler(t *testing.T) {
	r := NewRegistry("!")
	if err := r.Register(Command{Name: "invalid"}); err == nil {
		t.Fatal("command without handler must fail")
	}
}

func TestRegistryRejectsAliasesThatCollideWithinCommand(t *testing.T) {
	handler := func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error { return nil }

	tests := []struct {
		name    string
		aliases []string
	}{
		{name: "alias equals command name", aliases: []string{"PING"}},
		{name: "duplicate aliases", aliases: []string{"latency", "LATENCY"}},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			r := NewRegistry("!")
			if err := r.Register(Command{Name: "ping", Aliases: test.aliases, Handler: handler}); err == nil {
				t.Fatal("colliding aliases must be rejected")
			}
			if len(r.commands) != 0 {
				t.Fatalf("failed registration must not mutate registry: %#v", r.commands)
			}
		})
	}
}

func TestRegistryRejectsAliasCollidingWithExistingCommandName(t *testing.T) {
	r := NewRegistry("!")
	handler := func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error { return nil }
	if err := r.Register(Command{Name: "ping", Handler: handler}); err != nil {
		t.Fatal(err)
	}
	if err := r.Register(Command{Name: "pong", Aliases: []string{"PING"}, Handler: handler}); err == nil {
		t.Fatal("alias must not shadow an existing command")
	}
	if _, ok := r.commands["pong"]; ok {
		t.Fatal("failed registration must not add command name")
	}
}
