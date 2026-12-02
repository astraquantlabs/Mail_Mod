package automod

import "time"

// EvaluateMessage connects bounded event-window tracking to the deterministic
// policy engine. Exempt, disabled, invalid, and incomplete events do not enter
// the tracker, preventing avoidable memory use and tenant data accumulation.
func EvaluateMessage(cfg Config, tracker *WindowTracker, event Event, now time.Time) Result {
	if event.GuildID == "" || event.UserID == "" || !cfg.Enabled {
		return EvaluateAt(cfg, event, now)
	}
	if err := ValidateConfig(cfg); err != nil {
		return EvaluateAt(cfg, event, now)
	}
	if contains(cfg.ExemptChannelIDs, event.ChannelID) || intersects(cfg.ExemptRoleIDs, event.RoleIDs) {
		return EvaluateAt(cfg, event, now)
	}
	if tracker != nil {
		signals := tracker.Observe(event.GuildID, event.UserID, event.Content, now)
		event.RepeatedCount = signals.RepeatedCount
		event.MessageCount = signals.MessageCount
	}
	return EvaluateAt(cfg, event, now)
}
