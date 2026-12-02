package commands

import "errors"

var (
	ErrUnknownCommand = errors.New("unknown command")
	ErrUnauthenticated = errors.New("authentication required")
	ErrForbidden = errors.New("insufficient permissions")
)
