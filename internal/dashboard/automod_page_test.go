package dashboard

import (
	"bytes"
	"strings"
	"testing"

	"github.com/astraquantlabs/Program_bot-/internal/automod"
)

func TestAutoModPageShowsPerGuildPolicyAndControls(t *testing.T) {
	var out bytes.Buffer
	err := RenderAutoModPage(&out, "Example Community", automod.DefaultConfig())
	if err != nil {
		t.Fatal(err)
	}
	html := out.String()
	for _, want := range []string{"Example Community", "Conservative", "Balanced", "Strict", "Spam detection", "Mention abuse", "Link detection", "Emergency disable"} {
		if !strings.Contains(html, want) {
			t.Fatalf("page missing %q", want)
		}
	}
	if !strings.Contains(html, `value="conservative" selected`) {
		t.Fatal("new guild should default to conservative")
	}
}

func TestAutoModPageEscapesGuildName(t *testing.T) {
	var out bytes.Buffer
	if err := RenderAutoModPage(&out, `<script>alert(1)</script>`, automod.DefaultConfig()); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(out.String(), "<script>alert(1)</script>") {
		t.Fatal("guild name was not HTML-escaped")
	}
}
