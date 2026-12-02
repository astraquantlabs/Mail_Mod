package domain

type DiscordGuild struct {
	ID          string
	Name        string
	Owner       bool
	Permissions int64
	CanManage   bool
}

type GuildSummary struct {
	ID        string
	Name      string
	Installed bool
}

type ApplicationSummary struct {
	ID                 string
	ApplicantDiscordID string
	InviteURL          string
	GuildID            string
	GuildName          string
	ClaimedMembers     int
	VerifiedMembers    int
	Status             string
	CreatedAt          string
	ExpiresAt          string
}

type AuditSummary struct {
	ID             string
	ActorDiscordID string
	GuildID        string
	EventType      string
	Details        string
	CreatedAt      string
}
