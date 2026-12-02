package automod

import (
	"testing"
	"time"
)

func TestEvaluateMessageUsesBoundedWindowSignals(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Threshold = 3
	tracker := NewWindowTracker(10, time.Minute, 10)
	now := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)
	event := Event{GuildID: "guild-a", UserID: "user-a", Content: "same message"}

	first := EvaluateMessage(cfg, tracker, event, now)
	second := EvaluateMessage(cfg, tracker, event, now.Add(time.Second))
	third := EvaluateMessage(cfg, tracker, event, now.Add(2*time.Second))

	if first.Decision != DecisionAllow {
		t.Fatalf("first message should be allowed, got %s", first.Decision)
	}
	if second.Decision != DecisionAllow {
		t.Fatalf("second message below threshold should be allowed, got %s", second.Decision)
	}
	if third.Decision != DecisionReview {
		t.Fatalf("repeated message threshold should route to review, got %s", third.Decision)
	}
	if len(third.Findings) != 1 || third.Findings[0].Category != "spam" {
		t.Fatalf("expected spam finding from window tracker, got %+v", third.Findings)
	}
}

func TestEvaluateMessageDoesNotTrackExemptOrDisabledGuildEvents(t *testing.T) {
	cfg := DefaultConfig()
	cfg.ExemptRoleIDs = []string{"123456789012345678"}
	tracker := NewWindowTracker(10, time.Minute, 10)
	event := Event{GuildID: "guild-a", UserID: "user-a", RoleIDs: []string{"123456789012345678"}, Content: "same"}
	now := time.Now().UTC()

	EvaluateMessage(cfg, tracker, event, now)
	EvaluateMessage(cfg, tracker, event, now.Add(time.Second))
	if tracker.EntryCount() != 0 {
		t.Fatalf("exempt users should not consume tracker capacity, got %d entries", tracker.EntryCount())
	}

	cfg.Enabled = false
	event.RoleIDs = nil
	EvaluateMessage(cfg, tracker, event, now.Add(2*time.Second))
	if tracker.EntryCount() != 0 {
		t.Fatalf("disabled AutoMod should not track events, got %d entries", tracker.EntryCount())
	}
}

func TestEvaluateRejectsInvalidConfigurationForReview(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = Policy("unknown")
	got := Evaluate(cfg, Event{GuildID: "guild-a", UserID: "user-a", RepeatedCount: 100})
	if got.Decision != DecisionReview {
		t.Fatalf("invalid policy must be held for review, got %s", got.Decision)
	}
	if got.ConfigError == "" {
		t.Fatal("invalid configuration should expose a diagnostic")
	}
}

func TestEvaluateMessageDetectsRapidUniqueMessageFloods(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Threshold = 3
	tracker := NewWindowTracker(10, time.Minute, 10)
	now := time.Date(2026, 12, 2, 11, 0, 0, 0, time.UTC)
	event := Event{GuildID: "guild-a", UserID: "user-a"}

	var result Result
	for i, content := range []string{"first", "second", "third"} {
		event.Content = content
		result = EvaluateMessage(cfg, tracker, event, now.Add(time.Duration(i)*time.Second))
	}
	if result.Decision != DecisionReview {
		t.Fatalf("rapid unique messages should be reviewed as spam, got %s", result.Decision)
	}
	if len(result.Findings) != 1 || result.Findings[0].Category != "spam" {
		t.Fatalf("expected burst-spam finding, got %+v", result.Findings)
	}
	if result.Findings[0].Reason != "message burst exceeded configured threshold" {
		t.Fatalf("unexpected spam reason: %q", result.Findings[0].Reason)
	}
}
