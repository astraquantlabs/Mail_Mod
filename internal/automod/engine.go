// Package automod implements deterministic, bounded, explainable moderation
// evaluation. It deliberately separates detection from enforcement.
package automod

import (
	"fmt"
	"net/url"
	"strings"
	"time"
)

type Policy string

const (
	PolicyConservative Policy = "conservative"
	PolicyBalanced     Policy = "balanced"
	PolicyStrict       Policy = "strict"
)

type Decision string

const (
	DecisionAllow   Decision = "allow"
	DecisionLog     Decision = "log"
	DecisionReview  Decision = "review"
	DecisionWarn    Decision = "warn"
	DecisionDelete  Decision = "delete"
	DecisionTimeout Decision = "timeout"
)

type CategoryConfig struct {
	Enabled       bool `json:"enabled"`
	Threshold     int  `json:"threshold"`
	WindowSeconds int  `json:"window_seconds"`
}

type Config struct {
	Enabled                  bool           `json:"enabled"`
	MinEnforcementConfidence int            `json:"min_enforcement_confidence"`
	Policy                   Policy         `json:"policy"`
	Spam                     CategoryConfig `json:"spam"`
	Mentions                 CategoryConfig `json:"mentions"`
	Links                    CategoryConfig `json:"links"`
	Content                  ContentConfig  `json:"content"`
	ExemptRoleIDs            []string       `json:"exempt_role_ids"`
	ExemptChannelIDs         []string       `json:"exempt_channel_ids"`
}

type Event struct {
	GuildID       string
	UserID        string
	ChannelID     string
	RoleIDs       []string
	Content       string
	RepeatedCount int
	MessageCount  int
	MentionCount  int
	HasInviteLink bool
}

type Finding struct {
	Category   string
	Severity   int
	Confidence int
	Reason     string
}

type Result struct {
	GuildID     string
	UserID      string
	Decision    Decision
	RiskScore   int
	Findings    []Finding
	ConfigError string
}

// ScoreFindings computes a bounded 0-100 risk score. Evidence is weighted by
// both severity and confidence; within one detector category only the
// strongest contribution is counted, preventing correlated duplicate hits
// from inflating the score. The function is allocation-free.
func ScoreFindings(findings []Finding) int {
	score := 0
	for i, finding := range findings {
		if finding.Category == "" {
			continue
		}
		severity := finding.Severity
		if severity < 0 {
			severity = 0
		} else if severity > 100 {
			severity = 100
		}
		confidence := finding.Confidence
		if confidence < 0 {
			confidence = 0
		} else if confidence > 100 {
			confidence = 100
		}
		contribution := (severity*confidence + 50) / 100

		strongest := true
		for j := 0; j < i; j++ {
			if findings[j].Category != finding.Category {
				continue
			}
			priorSeverity := findings[j].Severity
			if priorSeverity < 0 {
				priorSeverity = 0
			} else if priorSeverity > 100 {
				priorSeverity = 100
			}
			priorConfidence := findings[j].Confidence
			if priorConfidence < 0 {
				priorConfidence = 0
			} else if priorConfidence > 100 {
				priorConfidence = 100
			}
			if (priorSeverity*priorConfidence+50)/100 >= contribution {
				strongest = false
				break
			}
		}
		if strongest {
			score += contribution
			if score >= 100 {
				return 100
			}
		}
	}
	return score
}

func DefaultConfig() Config {
	return Config{
		Enabled:                  true,
		MinEnforcementConfidence: 80,
		Policy:                   PolicyConservative,
		Spam:                     CategoryConfig{Enabled: true, Threshold: 4, WindowSeconds: 10},
		Mentions:                 CategoryConfig{Enabled: true, Threshold: 8, WindowSeconds: 10},
		Links:                    CategoryConfig{Enabled: false, Threshold: 1, WindowSeconds: 60},
	}
}

// Evaluate uses the current wall clock for time-bounded reputation entries.
// Stateful rate counting belongs in a bounded event-window service.
func Evaluate(cfg Config, event Event) Result {
	return EvaluateAt(cfg, event, time.Now())
}

// EvaluateAt is deterministic for a supplied clock. Callers provide bounded
// event counters and the time used to evaluate expiring reputation entries.
func EvaluateAt(cfg Config, event Event, now time.Time) Result {
	out := Result{GuildID: event.GuildID, UserID: event.UserID, Decision: DecisionAllow}
	if event.GuildID == "" || event.UserID == "" || !cfg.Enabled {
		return out
	}
	if err := ValidateConfig(cfg); err != nil {
		out.Decision = DecisionReview
		out.ConfigError = err.Error()
		return out
	}
	if contains(cfg.ExemptChannelIDs, event.ChannelID) || intersects(cfg.ExemptRoleIDs, event.RoleIDs) {
		return out
	}
	if cfg.Spam.Enabled && cfg.Spam.Threshold > 0 {
		switch {
		case event.RepeatedCount >= cfg.Spam.Threshold:
			out.Findings = append(out.Findings, Finding{Category: "spam", Severity: 35, Confidence: 60, Reason: "repeated messages exceeded configured threshold"})
		case event.MessageCount >= cfg.Spam.Threshold:
			out.Findings = append(out.Findings, Finding{Category: "spam", Severity: 35, Confidence: 55, Reason: "message burst exceeded configured threshold"})
		}
	}
	if cfg.Mentions.Enabled && cfg.Mentions.Threshold > 0 && event.MentionCount >= cfg.Mentions.Threshold {
		out.Findings = append(out.Findings, Finding{Category: "mention_abuse", Severity: 35, Confidence: 55, Reason: "mention count exceeded configured threshold"})
	}
	if cfg.Links.Enabled && cfg.Links.Threshold > 0 && event.HasInviteLink && cfg.Links.Threshold <= 1 {
		out.Findings = append(out.Findings, Finding{Category: "invite_link", Severity: 25, Confidence: 40, Reason: "invite link detected"})
	}
	if containsURL(event.Content) && cfg.Links.Enabled && cfg.Links.Threshold > 1 && event.HasInviteLink {
		out.Findings = append(out.Findings, Finding{Category: "link_signal", Severity: 10, Confidence: 25, Reason: "link signal requires policy review"})
	}
	out.Findings = append(out.Findings, DetectContentAt(cfg.Content, event.Content, now)...)
	out.RiskScore = ScoreFindings(out.Findings)
	if len(out.Findings) == 0 {
		return out
	}

	// Risk scores aggregate signals; they do not establish certainty. A
	// destructive action requires at least one independently high-confidence
	// finding. Current heuristic detectors deliberately remain below that gate.
	strongestConfidence := 0
	for _, finding := range out.Findings {
		if finding.Confidence > strongestConfidence {
			strongestConfidence = finding.Confidence
		}
	}
	minimumConfidence := cfg.MinEnforcementConfidence
	// 80 is a hard safety floor; server policy may raise it but cannot
	// lower it to make weak heuristics eligible for destructive actions.
	if minimumConfidence < 80 || minimumConfidence > 100 {
		minimumConfidence = 80
	}
	if strongestConfidence < minimumConfidence || independentFindingCategories(out.Findings) < 2 {
		// A single detector family can be wrong. Destructive actions require
		// corroboration from at least two distinct detector categories.
		out.Decision = DecisionReview
		return out
	}

	switch cfg.Policy {
	case PolicyBalanced:
		if out.RiskScore >= 60 {
			out.Decision = DecisionTimeout
		} else if out.RiskScore >= 25 {
			out.Decision = DecisionDelete
		} else {
			out.Decision = DecisionReview
		}
	case PolicyStrict:
		if out.RiskScore >= 70 && strongestConfidence >= 90 {
			out.Decision = DecisionTimeout
		} else if out.RiskScore >= 25 {
			out.Decision = DecisionDelete
		} else {
			out.Decision = DecisionWarn
		}
	default:
		out.Decision = DecisionReview
	}
	return out
}

func contains(items []string, value string) bool {
	for _, item := range items {
		if item != "" && item == value {
			return true
		}
	}
	return false
}

func intersects(a, b []string) bool {
	for _, x := range a {
		if contains(b, x) {
			return true
		}
	}
	return false
}

func containsURL(content string) bool {
	for _, token := range strings.Fields(content) {
		candidate := strings.Trim(token, "()<>{}[],'\"")
		if strings.HasPrefix(candidate, "https://") || strings.HasPrefix(candidate, "http://") {
			if u, err := url.ParseRequestURI(candidate); err == nil && u.Host != "" {
				return true
			}
		}
	}
	return false
}

// ValidateConfig rejects unsafe or malformed settings before they are stored.
// Server policy may increase the confidence requirement, but never lower it.
func ValidateConfig(cfg Config) error {
	switch cfg.Policy {
	case PolicyConservative, PolicyBalanced, PolicyStrict:
	default:
		return fmt.Errorf("unknown AutoMod policy %q", cfg.Policy)
	}
	if cfg.MinEnforcementConfidence < 80 || cfg.MinEnforcementConfidence > 100 {
		return fmt.Errorf("minimum enforcement confidence must be between 80 and 100")
	}
	if cfg.Spam.Threshold < 2 || cfg.Spam.Threshold > 50 || cfg.Spam.WindowSeconds < 1 || cfg.Spam.WindowSeconds > 3600 {
		return fmt.Errorf("spam threshold or window is outside allowed bounds")
	}
	if cfg.Mentions.Threshold < 2 || cfg.Mentions.Threshold > 100 || cfg.Mentions.WindowSeconds < 1 || cfg.Mentions.WindowSeconds > 3600 {
		return fmt.Errorf("mention threshold or window is outside allowed bounds")
	}
	if cfg.Links.Threshold < 1 || cfg.Links.Threshold > 50 || cfg.Links.WindowSeconds < 1 || cfg.Links.WindowSeconds > 3600 {
		return fmt.Errorf("link threshold or window is outside allowed bounds")
	}
	if len(cfg.Content.ProfanityTerms) > 10000 || len(cfg.Content.LexiconPacks) > 32 || len(cfg.Content.AdultDomains) > 50000 || len(cfg.Content.MaliciousDomains) > 50000 || len(cfg.Content.URLShortenerDomains) > 1000 {
		return fmt.Errorf("content lexicon or domain lists exceed allowed bounds")
	}
	for _, pack := range cfg.Content.LexiconPacks {
		if err := pack.Validate(); err != nil {
			return fmt.Errorf("invalid language lexicon pack: %w", err)
		}
	}
	for _, term := range cfg.Content.ProfanityTerms {
		if len([]rune(NormalizeForModeration(term))) > 128 {
			return fmt.Errorf("profanity lexicon entry is too long")
		}
	}
	if len(cfg.ExemptRoleIDs) > 100 || len(cfg.ExemptChannelIDs) > 100 {
		return fmt.Errorf("too many exempt roles or channels")
	}
	for _, id := range append(append([]string(nil), cfg.ExemptRoleIDs...), cfg.ExemptChannelIDs...) {
		if !validDiscordID(id) {
			return fmt.Errorf("invalid exempt role or channel ID")
		}
	}
	return nil
}

func validDiscordID(value string) bool {
	if len(value) < 17 || len(value) > 20 {
		return false
	}
	for _, r := range value {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func independentFindingCategories(findings []Finding) int {
	seen := make(map[string]struct{}, len(findings))
	for _, finding := range findings {
		if finding.Category == "" {
			continue
		}
		seen[finding.Category] = struct{}{}
	}
	return len(seen)
}
