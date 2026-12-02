package automod

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"time"
)

type ConfigStore interface {
	GetAutoModConfig(context.Context, string) (Config, error)
}

type EventRecorder interface {
	RecordAutoModEvent(context.Context, Result) error
}

type cachedConfig struct {
	config    Config
	expiresAt time.Time
	lastUsed  time.Time
}

type Processor struct {
	Configs         ConfigStore
	Recorder        EventRecorder
	Tracker         *WindowTracker
	Now             func() time.Time
	ConfigCacheTTL  time.Duration
	MaxCachedGuilds int

	configMu    sync.Mutex
	configCache map[string]cachedConfig
}

func NewProcessor(configs ConfigStore, recorder EventRecorder, tracker *WindowTracker) *Processor {
	if tracker == nil {
		tracker = NewWindowTracker(8192, 10*time.Second, 20)
	}
	return &Processor{
		Configs: configs, Recorder: recorder, Tracker: tracker, Now: time.Now,
		ConfigCacheTTL: 15 * time.Second, MaxCachedGuilds: 512,
		configCache: make(map[string]cachedConfig),
	}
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

	now := time.Now()
	if p.Now != nil {
		now = p.Now()
	}
	cfg, err := p.configForGuild(ctx, event.GuildID, now)
	if err != nil {
		return allowed, err
	}
	if !cfg.Enabled {
		return EvaluateAt(cfg, event, now), nil
	}
	if configErr := ValidateConfig(cfg); configErr != nil {
		result := EvaluateAt(cfg, event, now)
		return result, fmt.Errorf("invalid AutoMod configuration for guild %s: %w", event.GuildID, configErr)
	}

	tracker := p.Tracker
	if tracker == nil {
		return allowed, errors.New("AutoMod message tracker is unavailable")
	}
	signals := tracker.Observe(event.GuildID, event.UserID, event.Content, now)
	event.RepeatedCount = signals.RepeatedCount
	event.MessageCount = signals.MessageCount
	result := EvaluateAt(cfg, event, now)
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

func (p *Processor) configForGuild(ctx context.Context, guildID string, now time.Time) (Config, error) {
	ttl := p.ConfigCacheTTL
	if ttl <= 0 {
		ttl = 15 * time.Second
	}
	maxEntries := p.MaxCachedGuilds
	if maxEntries < 1 {
		maxEntries = 512
	}

	p.configMu.Lock()
	if p.configCache == nil {
		p.configCache = make(map[string]cachedConfig)
	}
	if cached, ok := p.configCache[guildID]; ok && now.Before(cached.expiresAt) {
		cached.lastUsed = now
		p.configCache[guildID] = cached
		p.configMu.Unlock()
		return cached.config, nil
	}
	delete(p.configCache, guildID)
	p.configMu.Unlock()

	cfg, err := p.Configs.GetAutoModConfig(ctx, guildID)
	if err != nil {
		return Config{}, err
	}

	p.configMu.Lock()
	defer p.configMu.Unlock()
	if len(p.configCache) >= maxEntries {
		p.evictOldestConfigLocked(now)
	}
	p.configCache[guildID] = cachedConfig{config: cfg, expiresAt: now.Add(ttl), lastUsed: now}
	return cfg, nil
}

func (p *Processor) evictOldestConfigLocked(now time.Time) {
	var oldestGuild string
	var oldest time.Time
	for guildID, cached := range p.configCache {
		if !now.Before(cached.expiresAt) {
			delete(p.configCache, guildID)
			continue
		}
		if oldestGuild == "" || cached.lastUsed.Before(oldest) {
			oldestGuild = guildID
			oldest = cached.lastUsed
		}
	}
	if len(p.configCache) >= p.MaxCachedGuilds && oldestGuild != "" {
		delete(p.configCache, oldestGuild)
	}
}
