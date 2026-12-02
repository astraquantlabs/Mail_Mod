// Package modmail contains the ticket domain model. Persistence and Discord
// transport are adapters; this package has no Discord or database dependency.
package modmail

import (
	"errors"
	"strings"
	"time"
)

type Status string

const (
	StatusOpen     Status = "open"
	StatusAssigned Status = "assigned"
	StatusWaiting  Status = "waiting"
	StatusClosed   Status = "closed"
	StatusBlocked  Status = "blocked"
)

var (
	ErrInvalidTicket  = errors.New("invalid ticket")
	ErrTicketClosed   = errors.New("ticket is not open")
	ErrInvalidMessage = errors.New("message requires author and body")
)

type Message struct {
	ID        string
	AuthorID  string
	Body      string
	Internal  bool
	CreatedAt time.Time
}

type Ticket struct {
	ID              string
	GuildID         string
	UserID          string
	AssignedStaffID string
	Status          Status
	Subject         string
	Messages        []Message
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

func (t *Ticket) validate() error {
	if t == nil || strings.TrimSpace(t.ID) == "" || strings.TrimSpace(t.GuildID) == "" || strings.TrimSpace(t.UserID) == "" {
		return ErrInvalidTicket
	}
	return nil
}
func (t *Ticket) Assign(staffID string) error {
	if err := t.validate(); err != nil {
		return err
	}
	if t.Status == StatusClosed || t.Status == StatusBlocked {
		return ErrTicketClosed
	}
	if strings.TrimSpace(staffID) == "" {
		return errors.New("staff ID is required")
	}
	t.AssignedStaffID = staffID
	t.Status = StatusAssigned
	t.touch()
	return nil
}
func (t *Ticket) Close(actorID string) error {
	if err := t.validate(); err != nil {
		return err
	}
	if strings.TrimSpace(actorID) == "" {
		return errors.New("actor ID is required")
	}
	if t.Status == StatusClosed {
		return nil
	}
	t.Status = StatusClosed
	t.touch()
	return nil
}
func (t *Ticket) Reopen(actorID string) error {
	if err := t.validate(); err != nil {
		return err
	}
	if strings.TrimSpace(actorID) == "" {
		return errors.New("actor ID is required")
	}
	if t.Status == StatusBlocked {
		return errors.New("blocked tickets cannot be reopened")
	}
	t.Status = StatusOpen
	t.touch()
	return nil
}
func (t *Ticket) AddMessage(message Message) error {
	if err := t.validate(); err != nil {
		return err
	}
	if t.Status == StatusClosed || t.Status == StatusBlocked {
		return ErrTicketClosed
	}
	if strings.TrimSpace(message.AuthorID) == "" || strings.TrimSpace(message.Body) == "" {
		return ErrInvalidMessage
	}
	if message.CreatedAt.IsZero() {
		message.CreatedAt = time.Now().UTC()
	}
	t.Messages = append(t.Messages, message)
	t.touch()
	return nil
}
func (t *Ticket) touch() { t.UpdatedAt = time.Now().UTC() }
