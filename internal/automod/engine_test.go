package automod

import "testing"

func TestEvaluateUsesDashboardPolicy(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = PolicyConservative
	cfg.Spam.Enabled = true
	cfg.Spam.RepeatedMessageThreshold = 3
	cfg.Spam.WindowSeconds = 10

	event := Event{GuildID:"g1", UserID:"u1", Content:"same message", RepeatedCount:3}
	got := Evaluate(cfg, event)
	if got.Decision != DecisionReview {
		t.Fatalf("conservative policy: want review, got %s", got.Decision)
	}
	cfg.Policy = PolicyBalanced
	got = Evaluate(cfg, event)
	if got.Decision != DecisionDelete {
		t.Fatalf("balanced policy: want delete, got %s", got.Decision)
	}
}

func TestExemptionsBypassDetectors(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Enabled = true
	cfg.Spam.RepeatedMessageThreshold = 2
	cfg.ExemptRoleIDs = []string{"trusted"}
	got := Evaluate(cfg, Event{GuildID:"g1", UserID:"u1", RoleIDs:[]string{"trusted"}, RepeatedCount:10})
	if got.Decision != DecisionAllow {
		t.Fatalf("exempt member should be allowed, got %s", got.Decision)
	}
}

func TestGuildIsolationIsPartOfEventAndResult(t *testing.T) {
	got := Evaluate(DefaultConfig(), Event{GuildID:"guild-alpha", UserID:"u1"})
	if got.GuildID != "guild-alpha" {
		t.Fatalf("result lost guild scope: %q", got.GuildID)
	}
}

func TestMultipleSignalsAccumulateWithoutAutoEscalatingUncertainCases(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = PolicyConservative
	cfg.Spam.Enabled = true
	cfg.Mentions.Enabled = true
	got := Evaluate(cfg, Event{GuildID:"g1", UserID:"u1", RepeatedCount:8, MentionCount:12})
	if got.RiskScore < 1 {
		t.Fatal("expected risk signals")
	}
	if got.Decision == DecisionBan {
		t.Fatal("uncertain heuristic signals must never directly ban")
	}
}

func TestEmergencyDisableStopsEnforcement(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Enabled = false
	cfg.Spam.Enabled = true
	cfg.Spam.Threshold = 1
	got := Evaluate(cfg, Event{GuildID:"g1", UserID:"u1", RepeatedCount:50})
	if got.Decision != DecisionAllow || len(got.Findings) != 0 {
		t.Fatalf("disabled AutoMod must not enforce or create findings: %#v", got)
	}
}
