package modmail

import "testing"

func TestTicketLifecycle(t *testing.T) {
	ticket := Ticket{ID: "t1", GuildID: "g1", UserID: "u1", Status: StatusOpen}
	if err := ticket.Assign("staff1"); err != nil {
		t.Fatal(err)
	}
	if ticket.AssignedStaffID != "staff1" {
		t.Fatal("assignment not recorded")
	}
	if err := ticket.Close("staff1"); err != nil {
		t.Fatal(err)
	}
	if ticket.Status != StatusClosed {
		t.Fatalf("want closed, got %s", ticket.Status)
	}
	if err := ticket.Reopen("staff1"); err != nil {
		t.Fatal(err)
	}
	if ticket.Status != StatusOpen {
		t.Fatalf("want open, got %s", ticket.Status)
	}
}

func TestClosedTicketCannotReceiveReply(t *testing.T) {
	ticket := Ticket{ID: "t1", GuildID: "g1", UserID: "u1", Status: StatusClosed}
	if err := ticket.AddMessage(Message{AuthorID: "u1", Body: "hello"}); err == nil {
		t.Fatal("expected closed ticket to reject reply")
	}
}

func TestInternalNoteIsNotPublicReply(t *testing.T) {
	ticket := Ticket{ID: "t1", GuildID: "g1", UserID: "u1", Status: StatusOpen}
	if err := ticket.AddMessage(Message{AuthorID: "staff1", Body: "internal", Internal: true}); err != nil {
		t.Fatal(err)
	}
	if !ticket.Messages[0].Internal {
		t.Fatal("internal flag lost")
	}
}
