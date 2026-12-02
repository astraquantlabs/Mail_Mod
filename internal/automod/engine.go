// Package automod implements deterministic, bounded, explainable moderation
// evaluation. It deliberately separates detection from enforcement.
package automod

import (
	"net/url"
	"strings"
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
	GuildID   string
	UserID    string
	Decision  Decision
	RiskScore int
	Findings  []Finding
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

// Evaluate is pure and deterministic. Stateful rate counting belongs in a
// bounded event-window service; callers provide its computed counters.
func Evaluate(cfg Config, event Event) Result {
	out := Result{GuildID: event.GuildID, UserID: event.UserID, Decision: DecisionAllow}
	if event.GuildID == "" || event.UserID == "" || !cfg.Enabled {
		return out
	}
	if contains(cfg.ExemptChannelIDs, event.ChannelID) || intersects(cfg.ExemptRoleIDs, event.RoleIDs) {
		return out
	}
	if cfg.Spam.Enabled && cfg.Spam.Threshold > 0 && event.RepeatedCount >= cfg.Spam.Threshold {
		out.Findings = append(out.Findings, Finding{Category: "spam", Severity: 35, Confidence: 60, Reason: "repeated messages exceeded configured threshold"})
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
	for _, finding := range out.Findings {
		out.RiskScore += finding.Severity
	}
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
	if strongestConfidence < minimumConfidence {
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
