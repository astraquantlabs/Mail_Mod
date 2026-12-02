package automod

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"strings"
)

// LexiconPack is a versioned language-specific word list. Source and License
// are mandatory so bundled or administrator-imported terms remain auditable.
type LexiconPack struct {
	Version  string        `json:"version"`
	Language string        `json:"language"`
	Source   string        `json:"source"`
	License  string        `json:"license"`
	Entries  []LexiconTerm `json:"entries"`
}

type LexiconTerm struct {
	Term     string `json:"term"`
	Severity int    `json:"severity"`
	Category string `json:"category,omitempty"`
}

// Validate rejects incomplete, untraceable, oversized, duplicate, or
// excessively short lexicon entries. A pack is not considered production
// ready until it contains at least 500 reviewed terms for its language.
func (p LexiconPack) Validate() error {
	if strings.TrimSpace(p.Version) == "" || strings.TrimSpace(p.Language) == "" {
		return fmt.Errorf("lexicon version and language are required")
	}
	if strings.TrimSpace(p.Source) == "" || strings.TrimSpace(p.License) == "" {
		return fmt.Errorf("lexicon source and license are required")
	}
	if len(p.Entries) < 500 {
		return fmt.Errorf("lexicon pack must contain at least 500 entries")
	}
	if len(p.Entries) > 10000 {
		return fmt.Errorf("lexicon pack exceeds 10000 entries")
	}
	seen := make(map[string]struct{}, len(p.Entries))
	for i, entry := range p.Entries {
		normalized := NormalizeForModeration(entry.Term)
		if len([]rune(normalized)) < 4 {
			return fmt.Errorf("entry %d is too short after normalization", i)
		}
		if len([]rune(normalized)) > 128 {
			return fmt.Errorf("entry %d exceeds 128 normalized characters", i)
		}
		if entry.Severity < 1 || entry.Severity > 100 {
			return fmt.Errorf("entry %d severity must be between 1 and 100", i)
		}
		switch entry.Category {
		case "", "profanity", "harassment", "slur", "sexual_content", "threat":
		default:
			return fmt.Errorf("entry %d has unsupported category", i)
		}
		if _, exists := seen[normalized]; exists {
			return fmt.Errorf("duplicate normalized lexicon entry at index %d", i)
		}
		seen[normalized] = struct{}{}
	}
	return nil
}

// LoadLexiconPack decodes a bounded JSON pack and validates its provenance
// and contents before returning it. It never fetches remote data.
func LoadLexiconPack(reader io.Reader) (LexiconPack, error) {
	var pack LexiconPack
	const maxPackBytes = 2 << 20
	raw, err := io.ReadAll(io.LimitReader(reader, maxPackBytes+1))
	if err != nil {
		return LexiconPack{}, fmt.Errorf("read lexicon pack: %w", err)
	}
	if len(raw) > maxPackBytes {
		return LexiconPack{}, fmt.Errorf("lexicon pack exceeds 2 MiB")
	}
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&pack); err != nil {
		return LexiconPack{}, fmt.Errorf("decode lexicon pack: %w", err)
	}
	var trailing any
	if err := decoder.Decode(&trailing); err != io.EOF {
		return LexiconPack{}, fmt.Errorf("lexicon pack must contain exactly one JSON value")
	}
	if err := pack.Validate(); err != nil {
		return LexiconPack{}, fmt.Errorf("validate lexicon pack: %w", err)
	}
	return pack, nil
}

// Terms returns a lowercase copy of the source terms. Runtime evasion folding
// is deliberately performed by the detector, not by this presentation helper.
func (p LexiconPack) Terms() []string {
	terms := make([]string, 0, len(p.Entries))
	for _, entry := range p.Entries {
		terms = append(terms, strings.ToLower(strings.TrimSpace(entry.Term)))
	}
	return terms
}
