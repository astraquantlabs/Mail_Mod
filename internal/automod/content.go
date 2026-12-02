package automod

import (
	"net"
	"net/url"
	"strings"
	"unicode"
)

// ContentConfig controls content and URL protections. Domain lists are
// administrator-managed reputation data; they must be refreshed from
// trusted feeds outside the message-processing hot path.
type ContentConfig struct {
	ProfanityEnabled               bool     `json:"profanity_enabled"`
	ProfanityTerms                 []string `json:"profanity_terms"`
	AdultProtectionEnabled         bool     `json:"adult_protection_enabled"`
	AdultDomains                   []string `json:"adult_domains"`
	MaliciousLinkProtectionEnabled bool     `json:"malicious_link_protection_enabled"`
	MaliciousDomains               []string `json:"malicious_domains"`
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
	if len(runes) < 5 {
		return false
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
	if cfg.AdultProtectionEnabled || cfg.MaliciousLinkProtectionEnabled {
		for _, host := range extractHosts(content) {
			if cfg.AdultProtectionEnabled && domainMatchesAny(host, cfg.AdultDomains) {
				findings = append(findings, Finding{
					Category: "adult_link", Severity: 60, Confidence: 90,
					Reason: "URL host matched the configured adult-domain blocklist",
				})
			}
			if cfg.MaliciousLinkProtectionEnabled && domainMatchesAny(host, cfg.MaliciousDomains) {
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
		candidate := strings.Trim(token, "()<>{}[],'\"")
		if !strings.Contains(candidate, "://") {
			continue
		}
		u, err := url.Parse(candidate)
		if err != nil || u.Host == "" {
			continue
		}
		host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
		if host == "" {
			continue
		}
		if ip := net.ParseIP(host); ip != nil {
			continue
		}
		if _, ok := seen[host]; !ok {
			seen[host] = struct{}{}
			hosts = append(hosts, host)
		}
	}
	return hosts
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
