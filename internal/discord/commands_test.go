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
