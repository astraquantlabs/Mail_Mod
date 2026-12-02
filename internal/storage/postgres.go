package storage

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/astraquantlabs/Program_bot-/internal/automod"
	"github.com/astraquantlabs/Program_bot-/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Postgres struct{ pool *pgxpool.Pool }

func OpenPostgres(ctx context.Context, databaseURL string) (*Postgres, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse PostgreSQL configuration: %w", err)
	}
	cfg.MaxConns, cfg.MinConns = 8, 1
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("create PostgreSQL pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to PostgreSQL: %w", err)
	}
	return &Postgres{pool: pool}, nil
}
func (p *Postgres) Close() {
	if p != nil && p.pool != nil {
		p.pool.Close()
	}
}
func (p *Postgres) Ping(ctx context.Context) error { return p.pool.Ping(ctx) }
func (p *Postgres) GetAutoModConfig(ctx context.Context, guildID string) (automod.Config, error) {
	cfg := automod.DefaultConfig()
	if guildID == "" {
		return cfg, fmt.Errorf("guild ID is required for AutoMod configuration")
	}

	var policy string
	var raw []byte
	err := p.pool.QueryRow(ctx, `select policy, config from public.automod_configs where guild_id=$1`, guildID).Scan(&policy, &raw)
	if err == pgx.ErrNoRows {
		encoded, marshalErr := json.Marshal(cfg)
		if marshalErr != nil {
			return cfg, fmt.Errorf("encode default AutoMod configuration: %w", marshalErr)
		}
		_, insertErr := p.pool.Exec(ctx, `insert into public.automod_configs(guild_id, policy, config)
			values($1, 'conservative', $2) on conflict(guild_id) do nothing`, guildID, encoded)
		if insertErr != nil {
			return cfg, fmt.Errorf("initialize AutoMod configuration: %w", insertErr)
		}
		return cfg, nil
	}
	if err != nil {
		return cfg, fmt.Errorf("load AutoMod configuration: %w", err)
	}
	if len(raw) > 0 {
		if err := json.Unmarshal(raw, &cfg); err != nil {
			return cfg, fmt.Errorf("decode AutoMod configuration: %w", err)
		}
	}
	switch automod.Policy(policy) {
	case automod.PolicyConservative, automod.PolicyBalanced, automod.PolicyStrict:
		cfg.Policy = automod.Policy(policy)
	default:
		cfg.Policy = automod.PolicyConservative
	}
	if cfg.MinEnforcementConfidence < 80 || cfg.MinEnforcementConfidence > 100 {
		cfg.MinEnforcementConfidence = 80
	}
	return cfg, nil
}

func (p *Postgres) RecordAutoModEvent(ctx context.Context, result automod.Result) error {
	if result.GuildID == "" || result.UserID == "" || len(result.Findings) == 0 {
		return fmt.Errorf("AutoMod audit event requires a guild, user, and finding")
	}
	evidence, err := json.Marshal(result.Findings)
	if err != nil {
		return fmt.Errorf("encode AutoMod evidence: %w", err)
	}
	categories := make([]string, 0, len(result.Findings))
	for _, finding := range result.Findings {
		categories = append(categories, finding.Category)
	}
	_, err = p.pool.Exec(ctx, `insert into public.automod_events(guild_id, user_id, category, risk_score, decision, evidence)
		values($1, $2, $3, $4, $5, $6)`,
		result.GuildID, result.UserID, strings.Join(categories, ","), result.RiskScore, string(result.Decision), string(evidence))
	if err != nil {
		return fmt.Errorf("persist AutoMod event: %w", err)
	}
	return nil
}

func (p *Postgres) IsGuildApproved(ctx context.Context, guildID string) (bool, error) {
	var approved bool
	err := p.pool.QueryRow(ctx, `select approved from public.bot_guilds where guild_id=$1`, guildID).Scan(&approved)
	if err != nil {
		return false, fmt.Errorf("check approved guild: %w", err)
	}
	return approved, nil
}
func (p *Postgres) CanManageGuild(ctx context.Context, userID, guildID string) (bool, error) {
	var allowed bool
	err := p.pool.QueryRow(ctx, `select exists(select 1 from public.global_owners go where go.user_id=$1) or exists (
		select 1 from public.guild_memberships gm join public.bot_guilds bg on bg.guild_id=gm.guild_id
		where gm.user_id=$1 and gm.guild_id=$2 and gm.can_manage=true and bg.approved=true and bg.installed=true
	)`, userID, guildID).Scan(&allowed)
	if err != nil {
		return false, fmt.Errorf("authorize guild management: %w", err)
	}
	return allowed, nil
}

// SyncDiscordMemberships replaces only Discord-derived memberships. Manually
// assigned dashboard staff memberships are preserved.
func (p *Postgres) SyncDiscordMemberships(ctx context.Context, userID, discordUserID string, guilds []domain.DiscordGuild) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `delete from public.guild_memberships where user_id=$1 and source='discord'`, userID); err != nil {
		return fmt.Errorf("clear stale Discord memberships: %w", err)
	}
	for _, g := range guilds {
		if !g.CanManage {
			continue
		}
		role := "admin"
		if g.Owner {
			role = "owner"
		}
		_, err = tx.Exec(ctx, `insert into public.guild_memberships(user_id,guild_id,discord_user_id,role,can_manage,source,verified_at)
			select $1,bg.guild_id,$2,$3,true,'discord',now() from public.bot_guilds bg
			where bg.guild_id=$4 and bg.approved=true and bg.installed=true
			on conflict(user_id,guild_id) do update set discord_user_id=excluded.discord_user_id,
			role=case when public.guild_memberships.source='manual' then public.guild_memberships.role else excluded.role end,
			can_manage=case when public.guild_memberships.source='manual' then public.guild_memberships.can_manage else true end,
			verified_at=now()`, userID, discordUserID, role, g.ID)
		if err != nil {
			return fmt.Errorf("sync guild membership %s: %w", g.ID, err)
		}
	}
	return tx.Commit(ctx)
}
func (p *Postgres) ListDashboardGuilds(ctx context.Context, userID string, globalOwner bool) ([]domain.GuildSummary, error) {
	query := `select guild_id,guild_name from public.bot_guilds where approved=true and installed=true order by guild_name`
	args := []any{}
	if !globalOwner {
		query = `select bg.guild_id,bg.guild_name from public.bot_guilds bg join public.guild_memberships gm on gm.guild_id=bg.guild_id where gm.user_id=$1 and gm.can_manage=true and bg.approved=true and bg.installed=true order by bg.guild_name`
		args = append(args, userID)
	}
	rows, err := p.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("list manageable guilds: %w", err)
	}
	defer rows.Close()
	var result []domain.GuildSummary
	for rows.Next() {
		var g domain.GuildSummary
		if err := rows.Scan(&g.ID, &g.Name); err != nil {
			return nil, err
		}
		result = append(result, g)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}

type Application struct {
	ID                  string
	ApplicantDiscordID  string
	InviteURL           string
	TargetGuildID       string
	TargetGuildName     string
	ClaimedMemberCount  int
	VerifiedMemberCount int
	Status              string
	ExpiresAt           time.Time
}

func (p *Postgres) CreateApplication(ctx context.Context, a Application) (Application, error) {
	err := p.pool.QueryRow(ctx, `insert into public.applications(applicant_discord_id,invite_url,target_guild_id,target_guild_name,claimed_member_count,verified_member_count,status,expires_at)
		values($1,$2,$3,$4,$5,$6,'pending',$7) returning application_id::text,status,expires_at`,
		a.ApplicantDiscordID, a.InviteURL, a.TargetGuildID, a.TargetGuildName, a.ClaimedMemberCount, a.VerifiedMemberCount, time.Now().Add(7*24*time.Hour),
	).Scan(&a.ID, &a.Status, &a.ExpiresAt)
	if err != nil {
		return Application{}, fmt.Errorf("create invite application: %w", err)
	}
	return a, nil
}
func (p *Postgres) DecideApplication(ctx context.Context, id, ownerDiscordID string, approve bool) (Application, error) {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return Application{}, err
	}
	defer tx.Rollback(ctx)
	status := "denied"
	if approve {
		status = "approved"
	}
	var a Application
	err = tx.QueryRow(ctx, `update public.applications set status=$2,decided_by_discord_id=$3,decided_at=now()
		where application_id=$1::uuid and status='pending' and expires_at>now()
		returning application_id::text,applicant_discord_id,invite_url,target_guild_id,target_guild_name,claimed_member_count,coalesce(verified_member_count,0),status,expires_at`,
		id, status, ownerDiscordID,
	).Scan(&a.ID, &a.ApplicantDiscordID, &a.InviteURL, &a.TargetGuildID, &a.TargetGuildName, &a.ClaimedMemberCount, &a.VerifiedMemberCount, &a.Status, &a.ExpiresAt)
	if err != nil {
		return Application{}, fmt.Errorf("application is not pending, expired, or does not exist: %w", err)
	}
	if approve {
		_, err = tx.Exec(ctx, `insert into public.guilds(guild_id,guild_name,bot_installed)
			values($1,$2,false) on conflict(guild_id) do update set guild_name=excluded.guild_name`, a.TargetGuildID, a.TargetGuildName)
		if err != nil {
			return Application{}, fmt.Errorf("register approved guild: %w", err)
		}
		_, err = tx.Exec(ctx, `insert into public.bot_guilds(guild_id,guild_name,approved,installed,approved_at)
			values($1,$2,true,false,now()) on conflict(guild_id) do update
			set guild_name=excluded.guild_name,approved=true,approved_at=now(),updated_at=now()`, a.TargetGuildID, a.TargetGuildName)
		if err != nil {
			return Application{}, fmt.Errorf("approve guild: %w", err)
		}
	}
	_, err = tx.Exec(ctx, `insert into public.audit_events(actor_discord_id,guild_id,event_type,details)
		values($1,case when $3='approved' then $2 else null end,$3,
		jsonb_build_object('application_id',$4,'status',$5,'target_guild_id',$2))`, ownerDiscordID, a.TargetGuildID, "application_"+status, a.ID, status)
	if err != nil {
		return Application{}, fmt.Errorf("write application audit event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return Application{}, err
	}
	return a, nil
}
func (p *Postgres) MarkGuildInstalled(ctx context.Context, guildID, guildName string) error {
	tag, err := p.pool.Exec(ctx, `update public.bot_guilds set installed=true,guild_name=case when $2='' then guild_name else $2 end,updated_at=now()
		where guild_id=$1 and approved=true`, guildID, guildName)
	if err != nil {
		return fmt.Errorf("mark guild installed: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("guild %s is not approved for installation", guildID)
	}
	return nil
}
func (p *Postgres) RevokeGuild(ctx context.Context, guildID, ownerDiscordID string) error {
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	tag, err := tx.Exec(ctx, `update public.bot_guilds set approved=false,installed=false,updated_at=now() where guild_id=$1 and approved=true`, guildID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("guild %s is not currently approved", guildID)
	}
	_, err = tx.Exec(ctx, `insert into public.audit_events(actor_discord_id,guild_id,event_type) values($1,$2,'guild_revoked')`, ownerDiscordID, guildID)
	if err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (p *Postgres) MarkGuildUninstalled(ctx context.Context, guildID string) error {
	_, err := p.pool.Exec(ctx, `update public.bot_guilds set installed=false,updated_at=now() where guild_id=$1`, guildID)
	if err != nil {
		return fmt.Errorf("mark guild uninstalled: %w", err)
	}
	return nil
}

func (p *Postgres) ListApprovedGuilds(ctx context.Context) ([]domain.GuildSummary, error) {
	rows, err := p.pool.Query(ctx, `select guild_id,guild_name,installed from public.bot_guilds where approved=true order by guild_name`)
	if err != nil {
		return nil, fmt.Errorf("list approved guilds: %w", err)
	}
	defer rows.Close()
	var result []domain.GuildSummary
	for rows.Next() {
		var g domain.GuildSummary
		if err := rows.Scan(&g.ID, &g.Name, &g.Installed); err != nil {
			return nil, err
		}
		result = append(result, g)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}
func (p *Postgres) ListApplicationSummaries(ctx context.Context) ([]domain.ApplicationSummary, error) {
	rows, err := p.pool.Query(ctx, `select application_id::text,applicant_discord_id,invite_url,target_guild_id,target_guild_name,
		claimed_member_count,coalesce(verified_member_count,0),status,created_at::text,expires_at::text
		from public.applications order by created_at desc limit 100`)
	if err != nil {
		return nil, fmt.Errorf("list applications: %w", err)
	}
	defer rows.Close()
	var result []domain.ApplicationSummary
	for rows.Next() {
		var a domain.ApplicationSummary
		if err := rows.Scan(&a.ID, &a.ApplicantDiscordID, &a.InviteURL, &a.GuildID, &a.GuildName, &a.ClaimedMembers, &a.VerifiedMembers, &a.Status, &a.CreatedAt, &a.ExpiresAt); err != nil {
			return nil, err
		}
		result = append(result, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}
func (p *Postgres) ListAuditSummaries(ctx context.Context) ([]domain.AuditSummary, error) {
	rows, err := p.pool.Query(ctx, `select event_id::text,coalesce(actor_discord_id,''),coalesce(guild_id,''),event_type,details::text,created_at::text
		from public.audit_events order by created_at desc limit 100`)
	if err != nil {
		return nil, fmt.Errorf("list audit events: %w", err)
	}
	defer rows.Close()
	var result []domain.AuditSummary
	for rows.Next() {
		var a domain.AuditSummary
		if err := rows.Scan(&a.ID, &a.ActorDiscordID, &a.GuildID, &a.EventType, &a.Details, &a.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, a)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return result, nil
}
