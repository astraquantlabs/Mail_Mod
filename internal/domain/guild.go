package domain

type DiscordGuild struct {
	ID string
	Name string
	Owner bool
	Permissions int64
	CanManage bool
}

type GuildSummary struct {
	ID string
	Name string
}
