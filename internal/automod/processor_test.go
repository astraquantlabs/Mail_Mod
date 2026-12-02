package automod

import (
	"context"
	"errors"
	"testing"
	"time"
)

type testConfigStore struct {
	config Config
	err    error
	calls  int
}

func (s *testConfigStore) GetAutoModConfig(context.Context, string) (Config, error) {
	s.calls++
	return s.config, s.err
}

type testEventRecorder struct {
	results []Result
	err     error
}

func (r *testEventRecorder) RecordAutoModEvent(_ context.Context, result Result) error {
	r.results = append(r.results, result)
	return r.err
}

func TestProcessorUsesBoundedMessageSignalsAndRecordsFindings(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Threshold = 2
	configs := &testConfigStore{config: cfg}
	recorder := &testEventRecorder{}
	tracker := NewWindowTracker(10, 10*time.Second, 10)
	processor := NewProcessor(configs, recorder, tracker)
	now := time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC)
	processor.Now = func() time.Time { return now }

	event := Event{GuildID: "guild-a", UserID: "user-a", Content: "repeat"}
	first, err := processor.Process(context.Background(), event)
	if err != nil {
		t.Fatal(err)
	}
	if len(first.Findings) != 0 {
		t.Fatalf("first message should not trigger spam: %+v", first)
	}

	now = now.Add(time.Second)
	second, err := processor.Process(context.Background(), event)
	if err != nil {
		t.Fatal(err)
	}
	if second.Decision != DecisionReview || len(second.Findings) == 0 {
		t.Fatalf("repeated message should be reviewed: %+v", second)
	}
	if len(recorder.results) != 1 {
		t.Fatalf("expected one audit record, got %d", len(recorder.results))
	}
	if configs.calls != 1 {
		t.Fatalf("guild configuration should be cached across messages, loaded %d times", configs.calls)
	}
}

func TestProcessorFailsOpenWhenConfigurationCannotLoad(t *testing.T) {
	configs := &testConfigStore{err: errors.New("database unavailable")}
	processor := NewProcessor(configs, &testEventRecorder{}, NewWindowTracker(10, time.Second, 2))
	result, err := processor.Process(context.Background(), Event{GuildID: "guild-a", UserID: "user-a", Content: "x"})
	if err == nil {
		t.Fatal("configuration error must be returned for operational logging")
	}
	if result.Decision != DecisionAllow || len(result.Findings) != 0 {
		t.Fatalf("configuration failure must not cause enforcement: %+v", result)
	}
}

func TestProcessorDoesNotRecordWhenAutoModIsDisabled(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Enabled = false
	cfg.Spam.Threshold = 1
	configs := &testConfigStore{config: cfg}
	recorder := &testEventRecorder{}
	processor := NewProcessor(configs, recorder, NewWindowTracker(10, time.Second, 2))
	result, err := processor.Process(context.Background(), Event{GuildID: "guild-a", UserID: "user-a", Content: "x"})
	if err != nil {
		t.Fatal(err)
	}
	if result.Decision != DecisionAllow || len(recorder.results) != 0 {
		t.Fatalf("disabled AutoMod should have no effects: result=%+v records=%d", result, len(recorder.results))
	}
}

func TestProcessorDoesNotRecordWithoutGuildIdentity(t *testing.T) {
	configs := &testConfigStore{config: DefaultConfig()}
	recorder := &testEventRecorder{}
	processor := NewProcessor(configs, recorder, NewWindowTracker(10, time.Second, 2))
	result, err := processor.Process(context.Background(), Event{UserID: "user-a", Content: "x"})
	if err != nil {
		t.Fatal(err)
	}
	if configs.calls != 0 || result.Decision != DecisionAllow || len(recorder.results) != 0 {
		t.Fatalf("invalid event must not touch storage: result=%+v calls=%d", result, configs.calls)
	}
}

func TestProcessorReturnsAuditFailureInsteadOfSilentlyProceeding(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Spam.Threshold = 2
	recorder := &testEventRecorder{err: errors.New("audit unavailable")}
	processor := NewProcessor(&testConfigStore{config: cfg}, recorder, NewWindowTracker(10, time.Second, 2))
	event := Event{GuildID: "guild-a", UserID: "user-a", Content: "message"}
	if _, err := processor.Process(context.Background(), event); err != nil {
		t.Fatal(err)
	}
	_, err := processor.Process(context.Background(), event)
	if err == nil {
		t.Fatal("audit failure must be surfaced to the caller")
	}
}

func TestProcessorRejectsInvalidConfigurationBeforeTracking(t *testing.T) {
	cfg := DefaultConfig()
	cfg.Policy = Policy("invalid")
	tracker := NewWindowTracker(10, time.Minute, 10)
	processor := NewProcessor(&testConfigStore{config: cfg}, &testEventRecorder{}, tracker)
	result, err := processor.Process(context.Background(), Event{GuildID: "guild-a", UserID: "user-a", Content: "repeat"})
	if err == nil {
		t.Fatal("invalid guild configuration must be surfaced for operator repair")
	}
	if result.Decision != DecisionReview || result.ConfigError == "" {
		t.Fatalf("invalid configuration must be held for review: %+v", result)
	}
	if tracker.EntryCount() != 0 {
		t.Fatalf("invalid configuration must not consume tracker capacity: %d", tracker.EntryCount())
	}
}

func TestProcessorRefreshesExpiredGuildConfiguration(t *testing.T) {
	configs := &testConfigStore{config: DefaultConfig()}
	processor := NewProcessor(configs, &testEventRecorder{}, NewWindowTracker(10, time.Minute, 10))
	now := time.Now()
	processor.Now = func() time.Time { return now }
	event := Event{GuildID: "guild-a", UserID: "user-a", Content: "message"}

	if _, err := processor.Process(context.Background(), event); err != nil {
		t.Fatal(err)
	}
	now = now.Add(16 * time.Second)
	if _, err := processor.Process(context.Background(), event); err != nil {
		t.Fatal(err)
	}
	if configs.calls != 2 {
		t.Fatalf("expired config should be refreshed, calls=%d", configs.calls)
	}
}

func TestProcessorBoundsCachedGuildConfigurations(t *testing.T) {
	configs := &testConfigStore{config: DefaultConfig()}
	processor := NewProcessor(configs, &testEventRecorder{}, NewWindowTracker(10, time.Minute, 10))
	processor.MaxCachedGuilds = 2
	now := time.Now()
	processor.Now = func() time.Time { return now }

	for _, guildID := range []string{"guild-a", "guild-b", "guild-c"} {
		if _, err := processor.Process(context.Background(), Event{GuildID: guildID, UserID: "user-a", Content: "x"}); err != nil {
			t.Fatal(err)
		}
		now = now.Add(time.Second)
	}
	if len(processor.configCache) > 2 {
		t.Fatalf("configuration cache exceeded cap: %d", len(processor.configCache))
	}
}
