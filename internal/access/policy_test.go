package access

import "testing"

func TestDashboardConfigurationRequiresOwnerOrManageGuild(t *testing.T) {
	cases := []struct {
		name  string
		actor Actor
		want  bool
	}{
		{"guild owner", Actor{GuildID: "g1", UserID: "u1", IsGuildOwner: true}, true},
		{"manager", Actor{GuildID: "g1", UserID: "u2", ManageGuild: true}, true},
		{"configured staff only", Actor{GuildID: "g1", UserID: "u3", RoleIDs: []string{"staff"}}, false},
		{"ordinary member", Actor{GuildID: "g1", UserID: "u4"}, false},
		{"missing guild", Actor{UserID: "u5", IsGuildOwner: true}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := CanManageDashboard(tc.actor, "g1"); got != tc.want {
				t.Fatalf("CanManageDashboard() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestConfiguredStaffCanUseStaffCommandsButCannotManageDashboard(t *testing.T) {
	actor := Actor{GuildID: "g1", UserID: "u1", RoleIDs: []string{"member", "staff"}}
	if !CanUseStaffCommand(actor, "g1", []string{"staff"}) {
		t.Fatal("configured staff role should grant staff command access")
	}
	if CanManageDashboard(actor, "g1") {
		t.Fatal("staff role alone must not grant dashboard configuration access")
	}
}

func TestModCommandAllowsOwnerManagerOrConfiguredStaff(t *testing.T) {
	staffRoles := []string{"moderator"}
	cases := []struct {
		name  string
		actor Actor
		want  bool
	}{
		{"owner", Actor{GuildID: "g1", UserID: "u1", IsGuildOwner: true}, true},
		{"manager", Actor{GuildID: "g1", UserID: "u2", ManageGuild: true}, true},
		{"configured moderator", Actor{GuildID: "g1", UserID: "u3", RoleIDs: []string{"moderator"}}, true},
		{"ordinary member", Actor{GuildID: "g1", UserID: "u4", RoleIDs: []string{"member"}}, false},
		{"wrong guild", Actor{GuildID: "g2", UserID: "u5", IsGuildOwner: true}, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := CanUseModCommand(tc.actor, "g1", staffRoles); got != tc.want {
				t.Fatalf("CanUseModCommand() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestEmptyStaffRoleConfigurationDoesNotGrantStaffAccess(t *testing.T) {
	actor := Actor{GuildID: "g1", UserID: "u1", RoleIDs: []string{"staff"}}
	if CanUseStaffCommand(actor, "g1", nil) {
		t.Fatal("no configured staff roles must mean no role-based staff access")
	}
}

func TestGuildScopeMustMatch(t *testing.T) {
	actor := Actor{GuildID: "g2", UserID: "u1", ManageGuild: true, RoleIDs: []string{"staff"}}
	if CanManageDashboard(actor, "g1") || CanUseStaffCommand(actor, "g1", []string{"staff"}) {
		t.Fatal("authorization must fail closed across guild boundaries")
	}
}
