package automod

import "testing"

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
		AdultProtectionEnabled: true,
		MaliciousLinkProtectionEnabled: true,
		AdultDomains: []string{"adult.example"},
		MaliciousDomains: []string{"phish.example"},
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
