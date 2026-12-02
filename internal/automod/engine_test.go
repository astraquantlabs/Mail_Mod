package automod

import (
	"encoding/json"
	"testing"
	"time"
)

func TestEvaluateUsesDashboardPolicy(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = PolicyConservative
	cfg.Spam.Enabled = true
	cfg.Spam.Threshold = 3
	cfg.Spam.WindowSeconds = 10

	event := Event{GuildID: "g1", UserID: "u1", Content: "same message", RepeatedCount: 3}
	got := Evaluate(cfg, event)
	if got.Decision != DecisionReview {
		t.Fatalf("conservative policy: want review, got %s", got.Decision)
	}
	cfg.Policy = PolicyBalanced
	got = Evaluate(cfg, event)
	if got.Decision != DecisionReview {
		t.Fatalf("weak heuristic evidence must be reviewed, not punished; got %s", got.Decision)
	}
}

func TestExemptionsBypassDetectors(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Enabled = true
	cfg.Spam.Threshold = 2
	cfg.ExemptRoleIDs = []string{"123456789012345678"}
	got := Evaluate(cfg, Event{GuildID: "g1", UserID: "u1", RoleIDs: []string{"123456789012345678"}, RepeatedCount: 10})
	if got.Decision != DecisionAllow {
		t.Fatalf("exempt member should be allowed, got %s", got.Decision)
	}
	if len(got.Findings) != 0 {
		t.Fatalf("exempt member should not create findings: %#v", got.Findings)
	}
}

func TestGuildIsolationIsPartOfEventAndResult(t *testing.T) {
	got := Evaluate(DefaultConfig(), Event{GuildID: "guild-alpha", UserID: "u1"})
	if got.GuildID != "guild-alpha" {
		t.Fatalf("result lost guild scope: %q", got.GuildID)
	}
}

func TestWeakCombinedSignalsNeverCauseAutomaticPunishment(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = PolicyStrict
	cfg.Spam.Enabled = true
	cfg.Mentions.Enabled = true
	got := Evaluate(cfg, Event{GuildID: "g1", UserID: "u1", RepeatedCount: 8, MentionCount: 12})
	if got.RiskScore < 1 {
		t.Fatal("expected risk signals")
	}
	if got.Decision == DecisionDelete || got.Decision == DecisionTimeout {
		t.Fatalf("uncorroborated heuristic signals must go to review, got %s", got.Decision)
	}
}

func TestEmergencyDisableStopsEnforcement(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Enabled = false
	cfg.Spam.Enabled = true
	cfg.Spam.Threshold = 1
	got := Evaluate(cfg, Event{GuildID: "g1", UserID: "u1", RepeatedCount: 50})
	if got.Decision != DecisionAllow || len(got.Findings) != 0 {
		t.Fatalf("disabled AutoMod must not enforce or create findings: %#v", got)
	}
}

func TestMissingIdentityFailsOpenWithoutSideEffects(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Threshold = 1
	got := Evaluate(cfg, Event{UserID: "u1", RepeatedCount: 50})
	if got.Decision != DecisionAllow || len(got.Findings) != 0 {
		t.Fatalf("incomplete event must not trigger action: %#v", got)
	}
}

func TestConfiguredConfidenceCannotLowerSafetyFloor(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = PolicyStrict
	cfg.MinEnforcementConfidence = 1
	cfg.Spam.Enabled = true
	cfg.Spam.Threshold = 1

	got := Evaluate(cfg, Event{GuildID: "g1", UserID: "u1", RepeatedCount: 20})
	if got.Decision != DecisionReview {
		t.Fatalf("lowering the configured threshold must not bypass the safety floor, got %s", got.Decision)
	}
}

func TestConfigJSONUsesStableDashboardFieldNames(t *testing.T) {
	encoded, err := json.Marshal(DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	var decoded map[string]any
	if err := json.Unmarshal(encoded, &decoded); err != nil {
		t.Fatal(err)
	}
	for _, key := range []string{"enabled", "min_enforcement_confidence", "policy", "spam", "mentions", "links", "content", "exempt_role_ids", "exempt_channel_ids"} {
		if _, ok := decoded[key]; !ok {
			t.Fatalf("serialized config missing stable field %q: %s", key, encoded)
		}
	}
}

func TestValidateConfigEnforcesSafeDashboardBounds(t *testing.T) {
	if err := ValidateConfig(DefaultConfig()); err != nil {
		t.Fatalf("default config should be valid: %v", err)
	}

	unsafe := DefaultConfig()
	unsafe.MinEnforcementConfidence = 79
	if err := ValidateConfig(unsafe); err == nil {
		t.Fatal("confidence below the hard safety floor must be rejected")
	}

	invalidPolicy := DefaultConfig()
	invalidPolicy.Policy = "unrestricted"
	if err := ValidateConfig(invalidPolicy); err == nil {
		t.Fatal("unknown policy must be rejected")
	}

	invalidRole := DefaultConfig()
	invalidRole.ExemptRoleIDs = []string{"not-a-discord-id"}
	if err := ValidateConfig(invalidRole); err == nil {
		t.Fatal("malformed exempt role ID must be rejected")
	}
}

func TestDestructiveActionsRequireIndependentDetectorCategories(t *testing.T) {
	single := []Finding{{Category: "spam", Severity: 80, Confidence: 95}}
	if got := independentFindingCategories(single); got != 1 {
		t.Fatalf("single detector category count = %d, want 1", got)
	}
	multiple := []Finding{
		{Category: "spam", Severity: 40, Confidence: 90},
		{Category: "mention_abuse", Severity: 40, Confidence: 92},
		{Category: "spam", Severity: 20, Confidence: 95},
	}
	if got := independentFindingCategories(multiple); got != 2 {
		t.Fatalf("duplicate findings must not count as independent categories; got %d", got)
	}
}

func TestEvaluateIncludesConfiguredContentDetectors(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Content = ContentConfig{
		ProfanityEnabled:               true,
		ProfanityTerms:                 []string{"badword"},
		AdultProtectionEnabled:         true,
		AdultDomains:                   []string{"adult.example"},
		MaliciousLinkProtectionEnabled: true,
		MaliciousDomains:               []string{"phish.example"},
	}
	got := Evaluate(cfg, Event{
		GuildID: "guild-1", UserID: "user-1",
		Content: "h! badword https://adult.example https://phish.example/login",
	})
	for _, category := range []string{"profanity", "adult_link", "malicious_link"} {
		if !hasCategory(got.Findings, category) {
			t.Errorf("expected %q finding, got %#v", category, got.Findings)
		}
	}
	if got.Decision != DecisionReview {
		t.Fatalf("content signals alone should be routed for review until corroborated, got %s", got.Decision)
	}
}

func TestRiskScoreIsBoundedAndUsesConfidenceWeightedEvidence(t *testing.T) {
	findings := []Finding{
		{Category: "spam", Severity: 80, Confidence: 50},
		{Category: "malicious_link", Severity: 100, Confidence: 100},
	}
	if got := ScoreFindings(findings); got != 100 {
		t.Fatalf("risk score must saturate at 100, got %d", got)
	}

	weak := []Finding{{Category: "spam", Severity: 80, Confidence: 25}}
	if got := ScoreFindings(weak); got != 20 {
		t.Fatalf("confidence-weighted score = %d, want 20", got)
	}
}

func TestRiskScoreDoesNotDoubleCountSameDetectorCategory(t *testing.T) {
	findings := []Finding{
		{Category: "spam", Severity: 70, Confidence: 90},
		{Category: "spam", Severity: 60, Confidence: 95},
	}
	if got := ScoreFindings(findings); got != 63 {
		t.Fatalf("same detector family should contribute only its strongest evidence, got %d", got)
	}
}

func TestRiskScoreIgnoresInvalidEvidenceAndClampsValues(t *testing.T) {
	findings := []Finding{
		{Category: "", Severity: 100, Confidence: 100},
		{Category: "mentions", Severity: 200, Confidence: 200},
		{Category: "links", Severity: -1, Confidence: 90},
	}
	if got := ScoreFindings(findings); got != 100 {
		t.Fatalf("score should clamp valid evidence to 100 and ignore unclassified evidence, got %d", got)
	}
}

func TestEvaluateAtUsesCallerClockForReputationExpiry(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Content.AdultProtectionEnabled = true
	cfg.Content.ReputationEntries = []ReputationEntry{{
		Domain: "adult.example", Category: "adult_link", Source: "test-feed",
		ExpiresAt: time.Date(2026, 12, 2, 12, 0, 0, 0, time.UTC),
	}}
	event := Event{GuildID: "12345678901234567", UserID: "22345678901234567", Content: "https://adult.example/page"}

	beforeExpiry := EvaluateAt(cfg, event, time.Date(2026, 12, 2, 11, 59, 0, 0, time.UTC))
	if len(beforeExpiry.Findings) != 1 || beforeExpiry.Findings[0].Category != "adult_link" {
		t.Fatalf("expected active reputation entry to match before expiry, got %#v", beforeExpiry.Findings)
	}
	afterExpiry := EvaluateAt(cfg, event, time.Date(2026, 12, 2, 12, 1, 0, 0, time.UTC))
	if len(afterExpiry.Findings) != 0 {
		t.Fatalf("expired reputation entry must not match after expiry, got %#v", afterExpiry.Findings)
	}
}
