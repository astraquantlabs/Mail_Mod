package commands

import "strings"

// Package commands defines the canonical command catalog. Discord adapters
// must derive both prefix and slash registrations from this catalog.
type Access string

const (
	AccessMember Access = "member"
	AccessStaff Access = "staff"
	AccessServerOwner Access = "server_owner"
	AccessBotOwner Access = "bot_owner"
)

type Group struct { Name, PrefixName, SlashName string }
type Command struct {
	Name string
	Group string
	Access Access
	PrefixName string
	SlashName string
	Aliases []string
	Description string
}
type Catalog struct {
	Groups map[string]Group
	Commands map[string]Command
}

func DefaultCatalog() Catalog {
	c := Catalog{Groups: map[string]Group{}, Commands: map[string]Command{}}
	for _, group := range []string{"auto-moderation", "security", "setup", "programming", "community", "modmail", "game"} {
		c.Groups[group] = Group{Name: group, PrefixName: "!" + group, SlashName: "/" + group}
	}
	add := func(key, group string, access Access, description string, aliases ...string) {
		path := key
		prefix, slash := "!" + path, "/" + path
		if group == "auto-moderation" || group == "security" || group == "setup" || group == "game" {
			root := group
			if group == "auto-moderation" { root = "auto-moderation" }
			if key == "automod" || key == "security" || key == "setup" { path = "" }
			if path != "" && len(path) > len(group)+1 && path[:len(group)+1] == group+"." { path = path[len(group)+1:] }
			if path == "" {
				prefix, slash = "!" + root, "/" + root
			} else {
				prefix = "!" + root + " " + strings.ReplaceAll(path, ".", " ")
				slashPath := strings.Split(path, ".")
				if len(slashPath) > 2 {
					slashPath = []string{strings.Join(slashPath[:len(slashPath)-1], "-"), slashPath[len(slashPath)-1]}
				}
				slash = "/" + root + " " + strings.Join(slashPath, " ")
			}
		}
		c.Commands[key] = Command{Name: path, Group: group, Access: access, PrefixName: prefix, SlashName: slash, Aliases: aliases, Description: description}
	}
	add("automod", "auto-moderation", AccessStaff, "Show AutoModeration status and policy.")
	for _, sub := range []string{"toggle", "allow", "disallow", "word", "word.add", "word.remove", "word.list", "policy", "policy.set", "policy.reset", "category", "category.enable", "category.disable", "threshold", "exempt.role.add", "exempt.role.remove", "exempt.channel.add", "exempt.channel.remove", "review", "review.approve", "review.reject", "appeal", "appeal.review", "events", "test", "emergency-disable", "enable"} {
		add("auto-moderation."+sub, "auto-moderation", AccessStaff, "Manage or inspect this server's AutoModeration.")
	}
	add("security", "security", AccessStaff, "Show server security configuration.")
	for _, sub := range []string{"status", "mode", "threshold", "trusted", "trusted.user.add", "trusted.user.remove", "trusted.role.add", "trusted.role.remove", "policy", "policy.autoban", "policy.containment", "policy.timeout", "policy.raid", "policy.raidsettings", "policy.strikes", "logs", "test", "raidmode"} {
		add("security."+sub, "security", AccessStaff, "Manage or inspect server security and anti-nuke protection.")
	}
	add("setup", "setup", AccessServerOwner, "Open server setup.")
	for _, sub := range []string{"staffperm", "staffperm.set", "staffperm.add", "staffperm.remove", "staffperm.reset", "starboard", "starboard.set", "starboard.disable", "health", "load", "unload", "reload", "sync", "shutdown"} {
		access := AccessServerOwner
		if sub == "health" || sub == "load" || sub == "unload" || sub == "reload" || sub == "sync" || sub == "shutdown" { access = AccessBotOwner }
		key := sub
		if sub != "staffperm" && sub != "starboard" && sub != "health" && sub != "load" && sub != "unload" && sub != "reload" && sub != "sync" && sub != "shutdown" { key = "setup." + sub }
		add(key, "setup", access, "Server setup and owner operations.")
	}
	for _, name := range []string{"run", "codecheck", "formatcode", "explainerror", "snippet", "snippets", "projectanalyze", "codereview", "gendocs", "dependencycheck", "regextest", "jsonformat", "yamlformat", "quiz", "quizanswer", "pypi", "pep", "docs", "stackoverflow", "charinfo", "snowflake", "zen", "ghrepo", "ghissue", "ghpr"} {
		var aliases []string
		if name == "docs" { aliases = []string{"doc"} }
		if name == "stackoverflow" { aliases = []string{"so", "stack"} }
		add(name, "programming", AccessMember, "Programming utility.", aliases...)
	}
	for _, name := range []string{"poll", "suggest", "suggestions", "suggestions.set", "suggestions.disable", "giveaway", "giveaway.start", "giveaway.end", "giveaway.reroll", "afk", "remind", "reminders", "unremind", "selfroles", "selfroles.add", "selfroles.remove", "iam", "iamnot", "subscribe", "tag", "tags", "rules", "welcomemsg", "mod", "modstats"} {
		add(name, "community", AccessStaff, "Staff-only community management command.")
	}
	add("contact", "modmail", AccessMember, "Open a Modmail conversation with staff.")
	for _, name := range []string{"reply", "areply", "close", "block", "unblock"} {
		var aliases []string
		if name == "reply" { aliases = []string{"r"} }
		add(name, "modmail", AccessStaff, "Staff-only Modmail thread operation.", aliases...)
	}
	for _, name := range []string{"trivia", "hangman", "tictactoe", "connect4", "rps", "coinflip", "numberguess"} {
		add("game."+name, "game", AccessMember, "Play a lightweight community game.")
	}
	for _, name := range []string{"help", "ping", "stats", "server", "members", "user"} {
		add(name, "programming", AccessMember, "General bot command.")
	}
	return c
}

type Principal struct {
	Authenticated bool
	IsStaff bool
	IsServerOwner bool
	IsBotOwner bool
}

// Authorize fails closed for unknown commands and unauthenticated principals.
// Bot-owner privileges do not silently turn an unrecognized command into a
// valid command; registration must exist in the catalog first.
func (c Catalog) Authorize(commandKey string, principal Principal) error {
	command, ok := c.Commands[commandKey]
	if !ok { return ErrUnknownCommand }
	if !principal.Authenticated { return ErrUnauthenticated }
	switch command.Access {
	case AccessMember:
		return nil
	case AccessStaff:
		if principal.IsStaff || principal.IsServerOwner || principal.IsBotOwner { return nil }
	case AccessServerOwner:
		if principal.IsServerOwner || principal.IsBotOwner { return nil }
	case AccessBotOwner:
		if principal.IsBotOwner { return nil }
	}
	return ErrForbidden
}
