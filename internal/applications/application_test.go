package applications

import (
	"testing"
	"time"
)

func TestNewApplicationValidatesAndNormalizes(t *testing.T) {
	app, err := NewApplication(Input{
		ApplicantID: "123456789012345678", InviteURL: "https://discord.gg/ExampleCode",
		TargetGuildID: "234567890123456789", ClaimedMemberCount: 120,
	}, time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatal(err)
	}
	if app.Status != StatusPending {
		t.Fatalf("status = %s", app.Status)
	}
	if !app.ExpiresAt.After(app.CreatedAt) {
		t.Fatal("expiry must follow creation")
	}
}

func TestNewApplicationRejectsNonDiscordInvite(t *testing.T) {
	_, err := NewApplication(Input{ApplicantID: "123456789012345678", InviteURL: "https://example.com", TargetGuildID: "234567890123456789", ClaimedMemberCount: 10}, time.Now())
	if err == nil {
		t.Fatal("expected non-Discord invite to be rejected")
	}
}

func TestApplicationDecisionIsOneTimeAndOwnerOnly(t *testing.T) {
	app, err := NewApplication(Input{ApplicantID: "123456789012345678", InviteURL: "https://discord.gg/ExampleCode", TargetGuildID: "234567890123456789", ClaimedMemberCount: 10}, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if err := app.Deny("staff", false, time.Now()); err == nil {
		t.Fatal("non-owner must not decide")
	}
	if err := app.Approve("owner", true, time.Now()); err != nil {
		t.Fatal(err)
	}
	if app.Status != StatusApproved {
		t.Fatalf("status = %s", app.Status)
	}
	if err := app.Approve("owner", true, time.Now()); err == nil {
		t.Fatal("decision must be immutable")
	}
}

func TestExpiredApplicationCannotBeDecided(t *testing.T) {
	now := time.Now()
	app, err := NewApplication(Input{ApplicantID: "123456789012345678", InviteURL: "https://discord.gg/ExampleCode", TargetGuildID: "234567890123456789", ClaimedMemberCount: 10}, now)
	if err != nil {
		t.Fatal(err)
	}
	if err := app.DecideAt("owner", true, app.ExpiresAt); err == nil {
		t.Fatal("expired application must not be approved")
	}
}

func TestNewApplicationRejectsArbitraryDiscordDomainPath(t *testing.T) {
	_, err := NewApplication(Input{ApplicantID: "123456789012345678", InviteURL: "https://discord.com/redirect/attacker", TargetGuildID: "234567890123456789", ClaimedMemberCount: 10}, time.Now())
	if err == nil {
		t.Fatal("only actual Discord invite paths should be accepted")
	}
}

func TestNewApplicationAcceptsCanonicalDiscordComInvite(t *testing.T) {
	_, err := NewApplication(Input{ApplicantID: "123456789012345678", InviteURL: "https://discord.com/invite/ExampleCode", TargetGuildID: "234567890123456789", ClaimedMemberCount: 10}, time.Now())
	if err != nil {
		t.Fatalf("canonical Discord invite rejected: %v", err)
	}
}
