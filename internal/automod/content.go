package automod

import (
	"fmt"
	"net"
	"net/url"
	"strings"
	"time"
	"unicode"
)

// ContentConfig controls content and URL protections. Domain lists are
// administrator-managed reputation data; they must be refreshed from
// trusted feeds outside the message-processing hot path.
type ReputationEntry struct {
	Domain    string    `json:"domain"`
	Category  string    `json:"category"`
	Source    string    `json:"source"`
	ExpiresAt time.Time `json:"expires_at"`
}

func (e ReputationEntry) Validate() error {
	if !validPublicHostname(strings.ToLower(strings.TrimSuffix(strings.TrimSpace(e.Domain), "."))) {
		return fmt.Errorf("invalid reputation domain")
	}
	if e.Category != "adult_link" && e.Category != "malicious_link" {
		return fmt.Errorf("unsupported reputation category")
	}
	if strings.TrimSpace(e.Source) == "" {
		return fmt.Errorf("reputation source is required")
	}
	if e.ExpiresAt.IsZero() {
		return fmt.Errorf("reputation expiry is required")
	}
	return nil
}

type ContentConfig struct {
	ProfanityEnabled               bool              `json:"profanity_enabled"`
	ProfanityTerms                 []string          `json:"profanity_terms"`
	LexiconPacks                   []LexiconPack     `json:"lexicon_packs"`
	AdultProtectionEnabled         bool              `json:"adult_protection_enabled"`
	AdultDomains                   []string          `json:"adult_domains"`
	MaliciousLinkProtectionEnabled bool              `json:"malicious_link_protection_enabled"`
	MaliciousDomains               []string          `json:"malicious_domains"`
	ShortenerProtectionEnabled     bool              `json:"shortener_protection_enabled"`
	URLShortenerDomains            []string          `json:"url_shortener_domains"`
	ReputationEntries              []ReputationEntry `json:"reputation_entries"`
}

// NormalizeForModeration folds common obfuscation into a compact comparison
// form. It is intentionally conservative and is not a full transliterator.
func NormalizeForModeration(input string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(input) {
		switch r {
		case '4', '@':
			r = 'a'
		case '3':
			r = 'e'
		case '1', '!':
			r = 'i'
		case '0':
			r = 'o'
		case '5', '$':
			r = 's'
		case '7':
			r = 't'
		}
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			b.WriteRune(r)
		}
	}
	return b.String()
}

func containsNormalizedTerm(normalized, term string) bool {
	term = NormalizeForModeration(term)
	runes := []rune(term)
	if len(runes) < 4 {
		return false
	}
	// Substring matching catches attached prefixes/suffixes (for example,
	// "hifuck" and "fuckhi"). Also tolerate one deleted character in the
	// normalized message, which covers punctuation used inside a word
	// (for example, "f#ck"). We intentionally do not use broad edit-distance
	// matching: it creates false positives for ordinary words such as "truck".
	if strings.Contains(normalized, term) {
		return true
	}
	for omitted := range runes {
		variant := make([]rune, 0, len(runes)-1)
		variant = append(variant, runes[:omitted]...)
		variant = append(variant, runes[omitted+1:]...)
		if strings.Contains(normalized, string(variant)) {
			return true
		}
	}
	return false
}

// DetectContent evaluates configured lexicon and domain reputation rules.
// Findings are evidence for the central risk engine; this function never
// performs Discord actions or fetches remote content.
func DetectContent(cfg ContentConfig, content string) []Finding {
	return DetectContentAt(cfg, content, time.Now())
}

// DetectContentAt evaluates content against static lists and unexpired,
// provenance-bearing reputation entries at a caller-supplied clock time.
func DetectContentAt(cfg ContentConfig, content string, now time.Time) []Finding {
	var findings []Finding
	if cfg.ProfanityEnabled {
		normalized := NormalizeForModeration(content)
		for _, term := range cfg.ProfanityTerms {
			if containsNormalizedTerm(normalized, term) {
				findings = append(findings, Finding{
					Category: "profanity", Severity: 35, Confidence: 85,
					Reason: "message matched a configured normalized profanity lexicon entry",
				})
				break
			}
		}
	}
	if cfg.ProfanityEnabled {
		normalized := NormalizeForModeration(content)
		for _, pack := range cfg.LexiconPacks {
			if pack.Validate() != nil {
				continue
			}
			for _, entry := range pack.Entries {
				if !containsNormalizedTerm(normalized, entry.Term) {
					continue
				}
				category := entry.Category
				if category == "" {
					category = "profanity"
				}
				findings = append(findings, Finding{
					Category: category, Severity: entry.Severity, Confidence: 82,
					Reason: "message matched a reviewed versioned language lexicon entry",
				})
				break
			}
		}
	}
	if cfg.AdultProtectionEnabled || cfg.MaliciousLinkProtectionEnabled {
		for _, host := range extractHosts(content) {
			if cfg.ShortenerProtectionEnabled && domainMatchesAny(host, cfg.URLShortenerDomains) {
				findings = append(findings, Finding{
					Category: "shortened_link", Severity: 20, Confidence: 55,
					Reason: "URL host matched a configured shortener; destination inspection is required",
				})
			}
			if cfg.AdultProtectionEnabled && (domainMatchesAny(host, cfg.AdultDomains) || reputationMatches(cfg.ReputationEntries, host, "adult_link", now)) {
				findings = append(findings, Finding{
					Category: "adult_link", Severity: 60, Confidence: 90,
					Reason: "URL host matched the configured adult-domain blocklist",
				})
			}
			if cfg.MaliciousLinkProtectionEnabled && (domainMatchesAny(host, cfg.MaliciousDomains) || reputationMatches(cfg.ReputationEntries, host, "malicious_link", now)) {
				findings = append(findings, Finding{
					Category: "malicious_link", Severity: 80, Confidence: 95,
					Reason: "URL host matched the configured malicious-domain blocklist",
				})
			}
		}
	}
	return findings
}

func extractHosts(content string) []string {
	var hosts []string
	seen := make(map[string]struct{})
	for _, token := range strings.Fields(content) {
		candidate := strings.Trim(token, "()<>{}[],'\\\"")
		candidate = strings.TrimRight(candidate, ".,!?;:")
		if candidate == "" {
			continue
		}
		// Accept explicit HTTP(S) URLs and common bare www links. Other
		// schemes are intentionally ignored; no URL is fetched in this path.
		if !strings.Contains(candidate, "://") {
			if !strings.HasPrefix(strings.ToLower(candidate), "www.") {
				continue
			}
			candidate = "https://" + candidate
		}
		u, err := url.Parse(candidate)
		if err != nil || u.Host == "" || u.User != nil {
			continue
		}
		if u.Scheme != "http" && u.Scheme != "https" {
			continue
		}
		host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
		if !validPublicHostname(host) {
			continue
		}
		if _, ok := seen[host]; !ok {
			seen[host] = struct{}{}
			hosts = append(hosts, host)
		}
	}
	return hosts
}

// validPublicHostname rejects IP literals and local/private names. This
// parsing guard does not replace DNS/IP checks in an isolated redirect service.
func validPublicHostname(host string) bool {
	if host == "" || strings.Contains(host, "%") {
		return false
	}
	if net.ParseIP(host) != nil {
		return false
	}
	if !strings.Contains(host, ".") || strings.HasSuffix(host, ".local") ||
		host == "localhost" || strings.HasSuffix(host, ".localhost") {
		return false
	}
	for _, label := range strings.Split(host, ".") {
		if label == "" || len(label) > 63 || label[0] == '-' || label[len(label)-1] == '-' {
			return false
		}
		for _, r := range label {
			if !(r >= 'a' && r <= 'z') && !(r >= '0' && r <= '9') && r != '-' {
				return false
			}
		}
	}
	return true
}

func domainMatchesAny(host string, domains []string) bool {
	for _, entry := range domains {
		domain := strings.ToLower(strings.TrimSpace(strings.TrimSuffix(entry, ".")))
		if domain == "" || strings.Contains(domain, "/") || strings.Contains(domain, ":") {
			continue
		}
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return true
		}
	}
	return false
}

func reputationMatches(entries []ReputationEntry, host, category string, now time.Time) bool {
	for _, entry := range entries {
		if entry.Validate() != nil || entry.Category != category || !entry.ExpiresAt.After(now) {
			continue
		}
		domain := strings.ToLower(strings.TrimSuffix(strings.TrimSpace(entry.Domain), "."))
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return true
		}
	}
	return false
}
