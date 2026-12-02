package applications

import (
	"context"
	"errors"
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/storage"
)

type fakeVerifier struct {
	details InviteDetails
	err     error
}

func (f fakeVerifier) Resolve(context.Context, string) (InviteDetails, error) {
	return f.details, f.err
}

type fakeRepository struct {
	created storage.Application
	err     error
}

func (f *fakeRepository) CreateApplication(_ context.Context, a storage.Application) (storage.Application, error) {
	f.created = a
	if f.err != nil {
		return storage.Application{}, f.err
	}
	a.ID = "application-id"
	a.Status = "pending"
	return a, nil
}

func (f *fakeRepository) DecideApplication(context.Context, string, string, bool) (storage.Application, error) {
	return storage.Application{}, nil
}

func TestSubmitRejectsCommandOutsideOfficialOwnerGuild(t *testing.T) {
	repo := &fakeRepository{}
	svc := NewService(repo, fakeVerifier{}, "111111111111111111", "222222222222222222")
	_, err := svc.Submit(context.Background(), "333333333333333333", "444444444444444444", "https://discord.gg/abc", "12", "555555555555555555")
	if err == nil {
		t.Fatal("expected command outside owner guild to be rejected")
	}
}

func TestSubmitRejectsInviteGuildMismatch(t *testing.T) {
	repo := &fakeRepository{}
	verifier := fakeVerifier{details: InviteDetails{GuildID: "666666666666666666", GuildName: "Wrong server"}}
	svc := NewService(repo, verifier, "111111111111111111", "222222222222222222")
	_, err := svc.Submit(context.Background(), "222222222222222222", "444444444444444444", "https://discord.gg/abc", "12", "555555555555555555")
	if err == nil {
		t.Fatal("expected mismatched invite guild ID to be rejected")
	}
}

func TestSubmitPersistsVerifiedInviteMetadata(t *testing.T) {
	repo := &fakeRepository{}
	verifier := fakeVerifier{details: InviteDetails{GuildID: "555555555555555555", GuildName: "Target server", ApproximateMembers: 37}}
	svc := NewService(repo, verifier, "111111111111111111", "222222222222222222")
	app, err := svc.Submit(context.Background(), "222222222222222222", "444444444444444444", "https://discord.gg/abc", "35", "555555555555555555")
	if err != nil {
		t.Fatal(err)
	}
	if app.VerifiedMemberCount != 37 || repo.created.TargetGuildName != "Target server" || repo.created.ClaimedMemberCount != 35 {
		t.Fatalf("unexpected application: %+v", app)
	}
}

func TestDecideRejectsNonOwner(t *testing.T) {
	repo := &fakeRepository{}
	svc := NewService(repo, fakeVerifier{}, "111111111111111111", "222222222222222222")
	if _, err := svc.Decide(context.Background(), "999999999999999999", "abc", true); err == nil {
		t.Fatal("expected non-owner decision to be rejected")
	}
}

func TestVerifierErrorsArePropagated(t *testing.T) {
	repo := &fakeRepository{}
	svc := NewService(repo, fakeVerifier{err: errors.New("bad invite")}, "111111111111111111", "222222222222222222")
	if _, err := svc.Submit(context.Background(), "222222222222222222", "444444444444444444", "https://discord.gg/abc", "1", "555555555555555555"); err == nil {
		t.Fatal("expected invite verification failure")
	}
}
