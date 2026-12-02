package automod

import (
	"context"
	"errors"
	"time"
)

type ConfigStore interface {
	GetAutoModConfig(context.Context, string) (Config, error)
}

type EventRecorder interface {
	RecordAutoModEvent(context.Context, Result) error
}

type Processor struct {
	Configs  ConfigStore
	Recorder EventRecorder
	Tracker  *WindowTracker
	Now      func() time.Time
}

func NewProcessor(configs ConfigStore, recorder EventRecorder, tracker *WindowTracker) *Processor {
	if tracker == nil {
		tracker = NewWindowTracker(8192, 10*time.Second, 20)
	}
	return &Processor{Configs: configs, Recorder: recorder, Tracker: tracker, Now: time.Now}
}

// Process evaluates one Discord message. Configuration or audit failures are
// returned to the caller; the result remains non-punitive on configuration
// failure. Enforcement is intentionally a separate, permission-checked stage.
func (p *Processor) Process(ctx context.Context, event Event) (Result, error) {
	allowed := Result{GuildID: event.GuildID, UserID: event.UserID, Decision: DecisionAllow}
	if event.GuildID == "" || event.UserID == "" {
		return allowed, nil
	}
	if p == nil || p.Configs == nil {
		return allowed, errors.New("AutoMod configuration store is unavailable")
	}

	cfg, err := p.Configs.GetAutoModConfig(ctx, event.GuildID)
	if err != nil {
		return allowed, err
	}
	if !cfg.Enabled {
		return Evaluate(cfg, event), nil
	}

	tracker := p.Tracker
	if tracker == nil {
		tracker = NewWindowTracker(8192, 10*time.Second, 20)
	}
	now := time.Now()
	if p.Now != nil {
		now = p.Now()
	}
	signals := tracker.Observe(event.GuildID, event.UserID, event.Content, now)
	event.RepeatedCount = signals.RepeatedCount
	result := Evaluate(cfg, event)
	if len(result.Findings) == 0 {
		return result, nil
	}
	if p.Recorder == nil {
		return result, errors.New("AutoMod event recorder is unavailable")
	}
	if err := p.Recorder.RecordAutoModEvent(ctx, result); err != nil {
		return result, err
	}
	return result, nil
}
