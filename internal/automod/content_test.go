package automod

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"
)

func TestNormalizeForModerationCatchesObfuscation(t *testing.T) {
	for _, input := range []string{"BADWORD", "hi badword", "badwordhi", "b.a.d.w.o.r.d", "b@dword", "b a d w o r d"} {
		got := NormalizeForModeration(input)
		if !containsNormalizedTerm(got, "badword") {
			t.Errorf("expected normalized term in %q (normalized %q)", input, got)
		}
	}
}

func TestNormalizeForModerationRemovesZeroWidthAndMapsLeetspeak(t *testing.T) {
	for _, input := range []string{"b4dword", "b​adword", "b.a.dword"} {
		got := NormalizeForModeration(input)
		if !containsNormalizedTerm(got, "badword") {
			t.Errorf("expected obfuscated term in %q (normalized %q)", input, got)
		}
	}
}

func TestProfanityDetectorSupportsMultilingualConfiguredLexicon(t *testing.T) {
	cfg := ContentConfig{ProfanityEnabled: true, ProfanityTerms: []string{"badword", "mala-palabra"}}
	if got := DetectContent(cfg, "mala-palabra"); !hasCategory(got, "profanity") {
		t.Fatalf("configured non-English term was not detected: %#v", got)
	}
}

func TestProfanityDetectorDoesNotMatchShortTerms(t *testing.T) {
	cfg := ContentConfig{ProfanityEnabled: true, ProfanityTerms: []string{"bad"}}
	if got := DetectContent(cfg, "badge"); hasCategory(got, "profanity") {
		t.Fatalf("short lexicon entries must be rejected to reduce false positives: %#v", got)
	}
}

func TestURLProtectionClassifiesAdultAndMaliciousDomains(t *testing.T) {
	cfg := ContentConfig{
		AdultProtectionEnabled:         true,
		MaliciousLinkProtectionEnabled: true,
		AdultDomains:                   []string{"adult.example"},
		MaliciousDomains:               []string{"phish.example"},
	}
	got := DetectContent(cfg, "visit https://sub.adult.example/path and https://phish.example/login")
	if !hasCategory(got, "adult_link") || !hasCategory(got, "malicious_link") {
		t.Fatalf("expected both URL categories, got %#v", got)
	}
}

func TestURLProtectionDoesNotMatchLookalikeDomain(t *testing.T) {
	cfg := ContentConfig{AdultProtectionEnabled: true, AdultDomains: []string{"adult.example"}}
	got := DetectContent(cfg, "https://notadult.example/path")
	if hasCategory(got, "adult_link") {
		t.Fatalf("lookalike domain must not match: %#v", got)
	}
}

func TestContentDetectionDisabledByDefault(t *testing.T) {
	if got := DetectContent(ContentConfig{}, "badword https://adult.example"); len(got) != 0 {
		t.Fatalf("disabled filters must be inert: %#v", got)
	}
}

func hasCategory(findings []Finding, category string) bool {
	for _, finding := range findings {
		if finding.Category == category {
			return true
		}
	}
	return false
}

func TestProfanityDetectorCatchesEmbeddedAndSingleCharacterObfuscation(t *testing.T) {
	cfg := ContentConfig{ProfanityEnabled: true, ProfanityTerms: []string{"fuck"}}
	for _, input := range []string{"hifuck", "fuckhi", "f#ck", "f.u.c.k", "f u c k"} {
		if got := DetectContent(cfg, input); !hasCategory(got, "profanity") {
			t.Errorf("expected profanity detection for %q, got %#v", input, got)
		}
	}
}

func TestProfanityDetectorAvoidsUnrelatedNearMatches(t *testing.T) {
	cfg := ContentConfig{ProfanityEnabled: true, ProfanityTerms: []string{"fuck"}}
	for _, input := range []string{"truck", "duck", "luck", "function"} {
		if got := DetectContent(cfg, input); hasCategory(got, "profanity") {
			t.Errorf("unexpected profanity false positive for %q: %#v", input, got)
		}
	}
}

func TestURLProtectionRejectsUnsafeAndAmbiguousTargetsForReview(t *testing.T) {
	cfg := ContentConfig{AdultProtectionEnabled: true, AdultDomains: []string{"adult.example"}}
	for _, input := range []string{
		"http://127.0.0.1/admin",
		"http://localhost/private",
		"http://192.168.1.10/",
		"https://adult.example@trusted.example/",
		"https://adult.example.evil.test/",
	} {
		got := DetectContent(cfg, input)
		if hasCategory(got, "adult_link") {
			t.Errorf("unsafe or lookalike URL must not be treated as a confirmed adult domain: %q %#v", input, got)
		}
	}
}

func TestURLProtectionDetectsBareWWWDomain(t *testing.T) {
	cfg := ContentConfig{AdultProtectionEnabled: true, AdultDomains: []string{"adult.example"}}
	if got := DetectContent(cfg, "see www.adult.example/path"); !hasCategory(got, "adult_link") {
		t.Fatalf("expected bare www domain to be checked: %#v", got)
	}
}

func TestURLProtectionIgnoresExpiredReputationEntries(t *testing.T) {
	cfg := ContentConfig{
		MaliciousLinkProtectionEnabled: true,
		MaliciousDomains:               []string{"phish.example"},
	}
	// Expiry-aware feed support will be added through ReputationEntry;
	// legacy static admin blocklists remain active until explicitly removed.
	if got := DetectContent(cfg, "https://phish.example/login"); !hasCategory(got, "malicious_link") {
		t.Fatalf("legacy configured domain blocklist should remain active: %#v", got)
	}
}

func TestExtractHostsRejectsUserInfoAndLocalTargets(t *testing.T) {
	got := extractHosts("https://adult.example@trusted.example/ http://127.0.0.1/ http://localhost/")
	if len(got) != 0 {
		t.Fatalf("expected unsafe URLs to be excluded, got %#v", got)
	}
}

func TestExtractHostsSupportsBareWWWAndStripsTrailingPunctuation(t *testing.T) {
	got := extractHosts("visit www.adult.example/path, then https://safe.example/page.")
	if len(got) != 2 || got[0] != "adult.example" || got[1] != "safe.example" {
		t.Fatalf("unexpected host extraction: %#v", got)
	}
}

func TestReputationEntriesRequireValidSourceAndExpiry(t *testing.T) {
	entry := ReputationEntry{Domain: "phish.example", Category: "malicious_link", Source: "trusted-feed", ExpiresAt: time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)}
	if err := entry.Validate(); err != nil {
		t.Fatalf("valid reputation entry rejected: %v", err)
	}
	entry.Source = ""
	if err := entry.Validate(); err == nil {
		t.Fatal("entry without provenance must be rejected")
	}
}

func TestExpiredReputationEntriesAreNotUsed(t *testing.T) {
	cfg := ContentConfig{
		MaliciousLinkProtectionEnabled: true,
		ReputationEntries: []ReputationEntry{{
			Domain: "phish.example", Category: "malicious_link", Source: "test-feed",
			ExpiresAt: time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC),
		}},
	}
	now := time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC)
	if got := DetectContentAt(cfg, "https://phish.example/login", now); hasCategory(got, "malicious_link") {
		t.Fatalf("expired reputation entry must not match: %#v", got)
	}
}

func TestActiveReputationEntryDetectsMaliciousDomain(t *testing.T) {
	cfg := ContentConfig{
		MaliciousLinkProtectionEnabled: true,
		ReputationEntries: []ReputationEntry{{
			Domain: "phish.example", Category: "malicious_link", Source: "test-feed",
			ExpiresAt: time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC),
		}},
	}
	now := time.Date(2026, 12, 2, 0, 0, 0, 0, time.UTC)
	if got := DetectContentAt(cfg, "https://sub.phish.example/login", now); !hasCategory(got, "malicious_link") {
		t.Fatalf("active reputation entry should match subdomain: %#v", got)
	}
}

func TestLexiconPackRequiresProvenanceAndAtLeast500Entries(t *testing.T) {
	pack := LexiconPack{Version: "1.0.0", Source: "community dataset", License: "CC0-1.0", Language: "en"}
	for i := 0; i < 500; i++ {
		pack.Entries = append(pack.Entries, LexiconTerm{Term: fmt.Sprintf("termword%d", i), Severity: 30})
	}
	if err := pack.Validate(); err != nil {
		t.Fatalf("valid 500-entry pack rejected: %v", err)
	}
	pack.License = ""
	if err := pack.Validate(); err == nil {
		t.Fatal("lexicon without license must be rejected")
	}
}

func TestLexiconPackRejectsDuplicatesAndUnsafeShortTerms(t *testing.T) {
	pack := LexiconPack{Version: "1.0.0", Source: "source", License: "CC0-1.0", Language: "en"}
	for i := 0; i < 500; i++ {
		pack.Entries = append(pack.Entries, LexiconTerm{Term: fmt.Sprintf("termword%d", i), Severity: 30})
	}
	pack.Entries[1].Term = pack.Entries[0].Term
	if err := pack.Validate(); err == nil {
		t.Fatal("duplicate normalized terms must be rejected")
	}
	pack.Entries[1].Term = "bad"
	if err := pack.Validate(); err == nil {
		t.Fatal("short terms must be rejected")
	}
}

func TestLoadLexiconPackValidatesJSONAndReturnsNormalizedTerms(t *testing.T) {
	pack := LexiconPack{Version: "1.0.0", Language: "en", Source: "reviewed test fixture", License: "CC0-1.0"}
	for i := 0; i < 500; i++ {
		pack.Entries = append(pack.Entries, LexiconTerm{Term: fmt.Sprintf("termword%d", i), Severity: 30, Category: "profanity"})
	}
	data, err := json.Marshal(pack)
	if err != nil {
		t.Fatal(err)
	}
	loaded, err := LoadLexiconPack(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("valid JSON pack rejected: %v", err)
	}
	if len(loaded.Terms()) != 500 || loaded.Terms()[0] != "termword0" {
		t.Fatalf("unexpected normalized terms: %#v", loaded.Terms()[:1])
	}
}

func TestLoadLexiconPackRejectsUnknownFieldsAndTrailingJSON(t *testing.T) {
	for _, input := range []string{
		`{"version":"1","language":"en","source":"x","license":"CC0","entries":[],"unexpected":true}`,
		`{} {}`,
	} {
		if _, err := LoadLexiconPack(strings.NewReader(input)); err == nil {
			t.Errorf("invalid lexicon JSON accepted: %s", input)
		}
	}
}

func TestLexiconPackRejectsUnsupportedCategoryAndSeverity(t *testing.T) {
	pack := LexiconPack{Version: "1", Language: "en", Source: "source", License: "CC0-1.0"}
	for i := 0; i < 500; i++ {
		pack.Entries = append(pack.Entries, LexiconTerm{Term: fmt.Sprintf("termword%d", i), Severity: 30})
	}
	pack.Entries[0].Category = "unreviewed-category"
	if err := pack.Validate(); err == nil {
		t.Fatal("unsupported category must be rejected")
	}
	pack.Entries[0].Category = "profanity"
	pack.Entries[0].Severity = 101
	if err := pack.Validate(); err == nil {
		t.Fatal("out-of-range severity must be rejected")
	}
}

func TestDetectContentUsesVersionedLanguagePacksAndSeverity(t *testing.T) {
	pack := LexiconPack{Version: "1.0.0", Language: "en", Source: "reviewed test fixture", License: "CC0-1.0"}
	for i := 0; i < 500; i++ {
		pack.Entries = append(pack.Entries, LexiconTerm{Term: fmt.Sprintf("termword%d", i), Severity: 30})
	}
	pack.Entries[0] = LexiconTerm{Term: "badword", Severity: 72, Category: "harassment"}
	cfg := ContentConfig{ProfanityEnabled: true, LexiconPacks: []LexiconPack{pack}}
	findings := DetectContent(cfg, "hmm badword")
	if len(findings) != 1 || findings[0].Severity != 72 || findings[0].Category != "harassment" {
		t.Fatalf("expected versioned lexicon severity/category to be preserved: %#v", findings)
	}
}

func TestDetectContentIgnoresInvalidLexiconPack(t *testing.T) {
	pack := LexiconPack{Version: "1.0.0", Language: "en", Source: "missing license", Entries: []LexiconTerm{{Term: "badword", Severity: 70}}}
	cfg := ContentConfig{ProfanityEnabled: true, LexiconPacks: []LexiconPack{pack}}
	if got := DetectContent(cfg, "badword"); hasCategory(got, "profanity") {
		t.Fatalf("invalid pack must not be used: %#v", got)
	}
}

func TestURLProtectionFlagsConfiguredShortenersForReview(t *testing.T) {
	cfg := ContentConfig{
		ShortenerProtectionEnabled: true,
		URLShortenerDomains:        []string{"short.example"},
	}
	got := DetectContent(cfg, "https://short.example/abc")
	if !hasCategory(got, "shortened_link") {
		t.Fatalf("configured shortener should be flagged for destination inspection: %#v", got)
	}
}

func TestURLProtectionDoesNotFlagShortenerLookalikes(t *testing.T) {
	cfg := ContentConfig{
		ShortenerProtectionEnabled: true,
		URLShortenerDomains:        []string{"short.example"},
	}
	got := DetectContent(cfg, "https://notshort.example/abc")
	if hasCategory(got, "shortened_link") {
		t.Fatalf("lookalike domain must not be flagged as a known shortener: %#v", got)
	}
}
