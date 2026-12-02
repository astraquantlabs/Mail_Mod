package commands

import "errors"

var (
	ErrUnknownCommand = errors.New("unknown command")
	ErrUnauthenticated = errors.New("authentication required")
	ErrForbidden = errors.New("insufficient permissions")
)

type Principal struct {
	Authenticated bool
	IsStaff bool
	IsServerOwner bool
	IsBotOwner bool
}

// Authorize fails closed for unknown commands and unauthenticated principals.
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
