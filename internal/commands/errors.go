package commands

import "errors"

var (
	ErrUnknownCommand  = errors.New("unknown command")
	ErrUnauthenticated = errors.New("authentication required")
	ErrForbidden       = errors.New("insufficient permissions")
)

type Principal struct {
	Authenticated bool
	IsStaff       bool
	IsServerOwner bool
	IsBotOwner    bool
}

// Authorize fails closed for unknown commands and unauthenticated principals.
func (c Catalog) Authorize(key string, p Principal) error {
	cmd, ok := c.Commands[key]
	if !ok {
		return ErrUnknownCommand
	}
	if !p.Authenticated {
		return ErrUnauthenticated
	}
	switch cmd.Access {
	case AccessMember:
		return nil
	case AccessStaff:
		if p.IsStaff || p.IsServerOwner || p.IsBotOwner {
			return nil
		}
	case AccessServerOwner:
		if p.IsServerOwner || p.IsBotOwner {
			return nil
		}
	case AccessBotOwner:
		if p.IsBotOwner {
			return nil
		}
	}
	return ErrForbidden
}
