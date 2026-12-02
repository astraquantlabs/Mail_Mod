package storage

import (
	"context"
	"fmt"

	"github.com/astraquantlabs/Program_bot-/internal/moderation"
)

func (p *Postgres) CreateCase(ctx context.Context, item moderation.Case) (moderation.Case, error) {
	if p == nil || p.pool == nil {
		return moderation.Case{}, fmt.Errorf("PostgreSQL storage is unavailable")
	}
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return moderation.Case{}, fmt.Errorf("begin moderation case transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	err = tx.QueryRow(ctx, `insert into public.moderation_cases
		(guild_id, target_user_id, actor_user_id, kind, reason, status)
		values ($1, $2, $3, $4, $5, $6)
		returning case_id::text, created_at`,
		item.GuildID, item.TargetUserID, item.ActorUserID,
		string(item.Kind), item.Reason, string(item.Status),
	).Scan(&item.ID, &item.CreatedAt)
	if err != nil {
		return moderation.Case{}, fmt.Errorf("insert moderation case: %w", err)
	}

	_, err = tx.Exec(ctx, `insert into public.audit_events
		(actor_discord_id, guild_id, event_type, details)
		values ($1, $2, 'moderation_case_created',
			jsonb_build_object('case_id', $3, 'target_user_id', $4, 'kind', $5, 'status', $6))`,
		item.ActorUserID, item.GuildID, item.ID, item.TargetUserID,
		string(item.Kind), string(item.Status),
	)
	if err != nil {
		return moderation.Case{}, fmt.Errorf("write moderation audit event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return moderation.Case{}, fmt.Errorf("commit moderation case: %w", err)
	}
	return item, nil
}

func (p *Postgres) ListCases(ctx context.Context, guildID, targetUserID string, limit int) ([]moderation.Case, error) {
	if p == nil || p.pool == nil {
		return nil, fmt.Errorf("PostgreSQL storage is unavailable")
	}
	rows, err := p.pool.Query(ctx, `select case_id::text, guild_id, target_user_id,
		actor_user_id, kind, reason, status, created_at
		from public.moderation_cases
		where guild_id = $1 and ($2 = '' or target_user_id = $2)
		order by case_id desc limit $3`, guildID, targetUserID, limit)
	if err != nil {
		return nil, fmt.Errorf("query moderation cases: %w", err)
	}
	defer rows.Close()

	items := make([]moderation.Case, 0)
	for rows.Next() {
		var item moderation.Case
		var kind, status string
		if err := rows.Scan(&item.ID, &item.GuildID, &item.TargetUserID,
			&item.ActorUserID, &kind, &item.Reason, &status, &item.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan moderation case: %w", err)
		}
		item.Kind = moderation.Kind(kind)
		item.Status = moderation.Status(status)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate moderation cases: %w", err)
	}
	return items, nil
}

func (p *Postgres) UpdateCaseStatus(ctx context.Context, guildID, caseID string, status moderation.Status) error {
	if p == nil || p.pool == nil {
		return fmt.Errorf("PostgreSQL storage is unavailable")
	}
	tx, err := p.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin moderation case status transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	tag, err := tx.Exec(ctx, `update public.moderation_cases
		set status = $3
		where guild_id = $1 and case_id = $2::bigint`,
		guildID, caseID, string(status))
	if err != nil {
		return fmt.Errorf("update moderation case status: %w", err)
	}
	if tag.RowsAffected() != 1 {
		return fmt.Errorf("moderation case %s was not found in guild %s", caseID, guildID)
	}
	_, err = tx.Exec(ctx, `insert into public.audit_events
		(guild_id, event_type, details)
		values ($1, 'moderation_case_status_updated',
			jsonb_build_object('case_id', $2, 'status', $3))`,
		guildID, caseID, string(status))
	if err != nil {
		return fmt.Errorf("write moderation status audit event: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit moderation case status: %w", err)
	}
	return nil
}
