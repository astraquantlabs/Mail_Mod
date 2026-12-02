package commands

import "testing"

func TestCatalogGroupsAndRequiredProgrammingUtilities(t *testing.T) {
	catalog := DefaultCatalog()
	for _, group := range []string{"auto-moderation", "security", "setup", "programming", "community", "modmail", "game"} {
		if _, ok := catalog.Groups[group]; !ok {
			t.Errorf("missing command group %q", group)
		}
	}
	for _, name := range []string{"pypi", "stackoverflow", "charinfo", "snowflake", "ghrepo", "ghissue", "ghpr"} {
		if _, ok := catalog.Commands[name]; !ok {
			t.Errorf("missing required programming command %q", name)
		}
	}
}

func TestRemovedCommandsAreNotExposed(t *testing.T) {
	catalog := DefaultCatalog()
	for _, name := range []string{"source", "branding", "invite", "raw", "runner"} {
		if _, ok := catalog.Commands[name]; ok {
			t.Errorf("removed command %q is still exposed", name)
		}
	}
}

func TestCommunityCommandsRequireStaff(t *testing.T) {
	catalog := DefaultCatalog()
	for name, command := range catalog.Commands {
		if command.Group == "community" && command.Access != AccessStaff {
			t.Errorf("community command %q has access %q; want %q", name, command.Access, AccessStaff)
		}
	}
}

func TestSecurityAndAutoModerationCommandsUseTheirGroups(t *testing.T) {
	catalog := DefaultCatalog()
	for name, command := range catalog.Commands {
		if name == "raidmode" || name == "security" || command.Group == "security" {
			if command.Group != "security" {
				t.Errorf("security command %q assigned to %q", name, command.Group)
			}
		}
		if name == "automod" || command.Group == "auto-moderation" {
			if command.Group != "auto-moderation" {
				t.Errorf("AutoMod command %q assigned to %q", name, command.Group)
			}
		}
	}
}

func TestSetupCommandsAreOwnerScoped(t *testing.T) {
	catalog := DefaultCatalog()
	for _, name := range []string{"setup", "staffperm", "starboard", "health", "load", "unload", "reload", "sync", "shutdown"} {
		command, ok := catalog.Commands[name]
		if !ok {
			t.Errorf("missing setup command %q", name)
			continue
		}
		wantAccess := AccessServerOwner
		if name == "health" || name == "load" || name == "unload" || name == "reload" || name == "sync" || name == "shutdown" {
			wantAccess = AccessBotOwner
		}
		if command.Group != "setup" || command.Access != wantAccess {
			t.Errorf("command %q has group=%q access=%q; want %q", name, command.Group, command.Access, wantAccess)
		}
	}
}

func TestPrefixAndSlashNamesAreGeneratedConsistently(t *testing.T) {
	catalog := DefaultCatalog()
	command, ok := catalog.Commands["ghrepo"]
	if !ok {
		t.Fatal("ghrepo missing")
	}
	if command.PrefixName != "!ghrepo" || command.SlashName != "/ghrepo" {
		t.Fatalf("unexpected command names: prefix=%q slash=%q", command.PrefixName, command.SlashName)
	}
}
