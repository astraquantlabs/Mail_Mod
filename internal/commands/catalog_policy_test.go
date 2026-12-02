package commands

import "testing"

func TestGroupRootsAndNestedNamesMatchRequestedNamespaces(t *testing.T) {
	c := DefaultCatalog()
	cases := []struct{ key, prefix, slash string }{
		{"automod", "!auto-moderation", "/auto-moderation"},
		{"security", "!security", "/security"},
		{"setup", "!setup", "/setup"},
		{"auto-moderation.word.add", "!auto-moderation word add", "/auto-moderation word add"},
		{"security.trusted.user.add", "!security trusted user add", "/security trusted-user add"},
		{"setup.starboard.set", "!setup starboard set", "/setup starboard set"},
		{"game.trivia", "!game trivia", "/game trivia"},
	}
	for _, tc := range cases {
		cmd, ok := c.Commands[tc.key]
		if !ok {
			t.Errorf("missing command key %q", tc.key)
			continue
		}
		if cmd.PrefixName != tc.prefix || cmd.SlashName != tc.slash {
			t.Errorf("%s names = (%q, %q), want (%q, %q)", tc.key, cmd.PrefixName, cmd.SlashName, tc.prefix, tc.slash)
		}
	}
}

func TestProgrammingUtilitiesAndAliasesAreRetained(t *testing.T) {
	c := DefaultCatalog()
	for _, name := range []string{"pypi", "stackoverflow", "charinfo", "snowflake", "ghrepo", "ghissue", "ghpr"} {
		if _, ok := c.Commands[name]; !ok {
			t.Errorf("missing %q", name)
		}
	}
	if got := c.Commands["stackoverflow"].Aliases; len(got) != 2 || got[0] != "so" || got[1] != "stack" {
		t.Fatalf("stackoverflow aliases = %v", got)
	}
}

func TestGamesAreAvailableToMembers(t *testing.T) {
	c := DefaultCatalog()
	for _, name := range []string{"trivia", "hangman", "tictactoe", "connect4", "rps", "coinflip", "numberguess"} {
		cmd, ok := c.Commands["game."+name]
		if !ok {
			t.Errorf("missing game %q", name)
			continue
		}
		if cmd.Access != AccessMember {
			t.Errorf("game %q access = %q", name, cmd.Access)
		}
	}
}

func TestAutoModerationAndSecurityControlsAreStaffOnly(t *testing.T) {
	c := DefaultCatalog()
	for key, cmd := range c.Commands {
		if cmd.Group == "auto-moderation" || cmd.Group == "security" {
			if cmd.Access != AccessStaff {
				t.Errorf("%q access = %q", key, cmd.Access)
			}
		}
	}
}
