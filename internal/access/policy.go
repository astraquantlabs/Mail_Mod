// Package access contains guild-scoped authorization decisions shared by
// Discord command handlers and dashboard services.
package access

type Actor struct {
	GuildID      string
	UserID       string
	IsGuildOwner bool
	ManageGuild  bool
	RoleIDs      []string
}

// CanManageDashboard authorizes server configuration. Configured staff roles
// intentionally do not grant this capability; only the guild owner or a
// member with Discord's Manage Server permission may change configuration.
func CanManageDashboard(actor Actor, guildID string) bool {
	if !validScope(actor, guildID) {
		return false
	}
	return actor.IsGuildOwner || actor.ManageGuild
}

// CanUseStaffCommand authorizes a staff-only operational command. Guild owner
// and Manage Server members are always eligible; configured staff roles grant
// only this operational scope.
func CanUseStaffCommand(actor Actor, guildID string, configuredStaffRoleIDs []string) bool {
	if !validScope(actor, guildID) {
		return false
	}
	if actor.IsGuildOwner || actor.ManageGuild {
		return true
	}
	return hasConfiguredRole(actor.RoleIDs, configuredStaffRoleIDs)
}

// CanUseModCommand applies the same strict server-local boundary to !mod.
func CanUseModCommand(actor Actor, guildID string, configuredStaffRoleIDs []string) bool {
	return CanUseStaffCommand(actor, guildID, configuredStaffRoleIDs)
}

func validScope(actor Actor, guildID string) bool {
	return guildID != "" && actor.GuildID != "" && actor.GuildID == guildID && actor.UserID != ""
}

func hasConfiguredRole(actorRoleIDs, configuredRoleIDs []string) bool {
	for _, actorRole := range actorRoleIDs {
		if actorRole == "" {
			continue
		}
		for _, configuredRole := range configuredRoleIDs {
			if configuredRole != "" && actorRole == configuredRole {
				return true
			}
		}
	}
	return false
}
