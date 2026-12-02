package commands

import "testing"

func TestAuthorizeUsesCommandAccessLevel(t *testing.T) {
	c := DefaultCatalog()
	staff := Principal{Authenticated: true, IsStaff: true}
	member := Principal{Authenticated: true}
	owner := Principal{Authenticated: true, IsServerOwner: true}
	botOwner := Principal{Authenticated: true, IsBotOwner: true}

	if err := c.Authorize("poll", staff); err != nil {
		t.Fatalf("staff should run community command: %v", err)
	}
	if err := c.Authorize("poll", member); err == nil {
		t.Fatal("ordinary member must not run community command")
	}
	if err := c.Authorize("staffperm", owner); err != nil {
		t.Fatalf("server owner should run setup command: %v", err)
	}
	if err := c.Authorize("shutdown", owner); err == nil {
		t.Fatal("server owner must not run global owner command")
	}
	if err := c.Authorize("shutdown", botOwner); err != nil {
		t.Fatalf("global bot owner should run owner command: %v", err)
	}
}

func TestAuthorizeFailsClosedForUnknownAndUnauthenticatedUsers(t *testing.T) {
	c := DefaultCatalog()
	if err := c.Authorize("does-not-exist", Principal{Authenticated: true, IsBotOwner: true}); err == nil {
		t.Fatal("unknown commands must be rejected")
	}
	if err := c.Authorize("ping", Principal{}); err == nil {
		t.Fatal("unauthenticated principal must be rejected")
	}
}
