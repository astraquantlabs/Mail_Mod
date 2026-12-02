package discord

import (
	"context"
	"errors"
	"testing"
)

type fakeGuildStore struct {
	approved bool
	err      error
}

func (f fakeGuildStore) IsGuildApproved(context.Context, string) (bool, error) {
	return f.approved, f.err
}

type fakeGuildClient struct{ left []string }

func (f *fakeGuildClient) LeaveGuild(_ context.Context, id string) error {
	f.left = append(f.left, id)
	return nil
}

func TestGuildPolicyLeavesUnapprovedGuild(t *testing.T) {
	client := &fakeGuildClient{}
	policy := GuildPolicy{Store: fakeGuildStore{approved: false}, Client: client}
	if err := policy.HandleGuildJoin(context.Background(), "123456789012345678"); err != nil {
		t.Fatal(err)
	}
	if len(client.left) != 1 || client.left[0] != "123456789012345678" {
		t.Fatalf("left guilds = %#v", client.left)
	}
}

func TestGuildPolicyKeepsApprovedGuild(t *testing.T) {
	client := &fakeGuildClient{}
	policy := GuildPolicy{Store: fakeGuildStore{approved: true}, Client: client}
	if err := policy.HandleGuildJoin(context.Background(), "123456789012345678"); err != nil {
		t.Fatal(err)
	}
	if len(client.left) != 0 {
		t.Fatalf("unexpected leave: %#v", client.left)
	}
}

func TestGuildPolicyFailsClosedWhenStoreErrors(t *testing.T) {
	client := &fakeGuildClient{}
	policy := GuildPolicy{Store: fakeGuildStore{err: errors.New("db unavailable")}, Client: client}
	if err := policy.HandleGuildJoin(context.Background(), "123456789012345678"); err == nil {
		t.Fatal("expected storage error")
	}
	if len(client.left) != 1 {
		t.Fatalf("guild must be left when authorization cannot be verified; got %#v", client.left)
	}
}
