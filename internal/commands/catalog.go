package commands

// Package commands contains the canonical command and authorization catalog.
// Discord adapters should generate prefix and slash registrations from this
// catalog so both entry points enforce identical access rules.

type Access string

const (
	AccessMember      Access = "member"
	AccessStaff       Access = "staff"
	AccessServerOwner Access = "server_owner"
	AccessBotOwner    Access = "bot_owner"
)

type Group struct {
	Name       string
	PrefixName string
	SlashName  string
}

type Command struct {
	Name       string
	Group      string
	Access     Access
	PrefixName string
	SlashName  string
	Aliases    []string
	Description string
}

type Catalog struct {
	Groups   map[string]Group
	Commands map[string]Command
}

func DefaultCatalog() Catalog {
	c := Catalog{Groups: map[string]Group{}, Commands: map[string]Command{}}
	for _, name := range []string{"auto-moderation", "security", "setup", "programming", "community", "modmail", "game"} {
		c.Groups[name] = Group{Name: name, PrefixName: "!" + name, SlashName: "/" + name}
	}
	add := func(key, group string, access Access, description string, aliases ...string) {
		short := key
		if i := lastDot(key); i >= 0 { short = key[i+1:] }
		prefix := "!" + short
		slash := "/" + short
		if group == "auto-moderation" { prefix = "!auto-moderation " + short; slash = "/auto-moderation " + short }
		if group == "security" { prefix = "!security " + short; slash = "/security " + short }
		if group == "setup" { prefix = "!setup " + short; slash = "/setup " + short }
		if group == "game" { prefix = "!game " + short; slash = "/game " + short }
		c.Commands[key] = Command{Name: short, Group: group, Access: access, PrefixName: prefix, SlashName: slash, Aliases: aliases, Description: description}
	}
	add("auto-moderation", "auto-moderation", AccessStaff, "Show AutoModeration status and policy.")
	for _, name := range []string{"toggle", "allow", "disallow", "word", "word.add", "word.remove", "word.list", "policy", "policy.set", "policy.reset", "category", "category.enable", "category.disable", "threshold", "exempt.role.add", "exempt.role.remove", "exempt.channel.add", "exempt.channel.remove", "review", "review.approve", "review.reject", "appeal", "appeal.review", "events", "test", "emergency-disable", "enable"} {
		add("auto-moderation."+name, "auto-moderation", AccessStaff, "Manage or inspect this server's AutoModeration.")
	}

	add("security", "security", AccessStaff, "Show server security configuration.")
	for _, name := range []string{"status", "mode", "threshold", "trusted", "trusted.user.add", "trusted.user.remove", "trusted.role.add", "trusted.role.remove", "policy", "policy.autoban", "policy.containment", "policy.timeout", "policy.raid", "policy.raidsettings", "policy.strikes", "logs", "test", "raidmode"} {
		add("security."+name, "security", AccessStaff, "Manage or inspect server security and anti-nuke protection.")
	}

	add("setup", "setup", AccessServerOwner, "Open server setup.")
	for _, name := range []string{"staffperm", "staffperm.set", "staffperm.add", "staffperm.remove", "staffperm.reset", "starboard", "starboard.set", "starboard.disable", "health", "load", "unload", "reload", "sync", "shutdown"} {
		access := AccessServerOwner
		if name == "health" || name == "load" || name == "unload" || name == "reload" || name == "sync" || name == "shutdown" { access = AccessBotOwner }
		add("setup."+name, "setup", access, "Server setup and owner operations.")
	}

	// Programming utilities explicitly retained by the project owner.
	for _, name := range []string{"run", "codecheck", "formatcode", "explainerror", "snippet", "snippets", "projectanalyze", "codereview", "gendocs", "dependencycheck", "regextest", "jsonformat", "yamlformat", "quiz", "quizanswer", "pypi", "pep", "docs", "stackoverflow", "charinfo", "snowflake", "zen", "ghrepo", "ghissue", "ghpr"} {
		aliases := []string(nil)
		if name == "docs" { aliases = []string{"doc"} }
		if name == "stackoverflow" { aliases = []string{"so", "stack"} }
		add(name, "programming", AccessMember, "Programming utility.")
		if len(aliases) > 0 { command := c.Commands[name]; command.Aliases = aliases; c.Commands[name] = command }
	}

	// Community operations are deliberately staff-only per the requested policy.
	for _, name := range []string{"poll", "suggest", "suggestions", "suggestions.set", "suggestions.disable", "giveaway", "giveaway.start", "giveaway.end", "giveaway.reroll", "afk", "remind", "reminders", "unremind", "selfroles", "selfroles.add", "selfroles.remove", "iam", "iamnot", "subscribe", "tag", "tags", "rules", "welcomemsg"} {
		add(name, "community", AccessStaff, "Staff-only community management command.")
	}

	// Modmail thread actions are staff-only; opening a ticket remains a member action.
	add("contact", "modmail", AccessMember, "Open a Modmail conversation with staff.")
	for _, name := range []string{"reply", "areply", "close", "block", "unblock"} {
		aliases := []string(nil)
		if name == "reply" { aliases = []string{"r"} }
		add(name, "modmail", AccessStaff, "Staff-only Modmail thread operation.", aliases...)
	}

	for _, name := range []string{"trivia", "hangman", "tictactoe", "connect4", "rps", "coinflip", "numberguess"} {
		add("game."+name, "game", AccessMember, "Play a lightweight community game.")
	}

	for _, name := range []string{"help", "ping", "stats", "server", "members", "user", "mod", "modstats"} {
		group, access := "programming", AccessMember
		if name == "mod" || name == "modstats" { group, access = "community", AccessStaff }
		add(name, group, access, "General bot command.")
	}
	return c
}

func lastDot(value string) int {
	for i := len(value)-1; i >= 0; i-- { if value[i] == '.' { return i } }
	return -1
}
