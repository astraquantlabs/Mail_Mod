package applications

import (
	"net/url"
	"testing"
)

func TestValidateInviteURLAcceptsDiscordInviteForms(t *testing.T) {
	for _, raw := range []string{"https://discord.gg/AbCdEf", "https://discord.com/invite/AbCdEf"} {
		if err := validateInviteURL(raw); err != nil {
			t.Errorf("%s: %v", raw, err)
		}
	}
}
func TestValidateInviteURLRejectsLookalikeHostsAndMalformedPaths(t *testing.T) {
	for _, raw := range []string{"https://discord.gg.evil.test/code", "http://discord.gg/code", "https://discord.com/not-invite/code", "https://discord.com/invite/a/b", "https://user@discord.gg/code"} {
		if err := validateInviteURL(raw); err == nil {
			t.Errorf("expected %s to be rejected", raw)
		}
	}
}
func TestInstallURLLocksTargetGuild(t *testing.T) {
	raw, err := InstallURLForGuild("123456789012345678", "234567890123456789")
	if err != nil {
		t.Fatal(err)
	}
	u, err := url.Parse(raw)
	if err != nil {
		t.Fatal(err)
	}
	q := u.Query()
	if q.Get("guild_id") != "234567890123456789" || q.Get("disable_guild_select") != "true" {
		t.Fatalf("unexpected target restriction: %s", raw)
	}
}
