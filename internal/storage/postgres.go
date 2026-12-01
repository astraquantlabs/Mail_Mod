package storage

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Postgres struct { pool *pgxpool.Pool }

func OpenPostgres(ctx context.Context, databaseURL string) (*Postgres, error) {
	cfg, err := pgxpool.ParseConfig(databaseURL)
	if err != nil { return nil, fmt.Errorf("parse PostgreSQL configuration: %w", err) }
	cfg.MaxConns, cfg.MinConns = 8, 1
	cfg.MaxConnLifetime, cfg.MaxConnIdleTime = 30*time.Minute, 5*time.Minute
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil { return nil, fmt.Errorf("create PostgreSQL pool: %w", err) }
	pingCtx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil { pool.Close(); return nil, fmt.Errorf("connect to PostgreSQL: %w", err) }
	return &Postgres{pool:pool}, nil
}
func (p *Postgres) Close() { if p != nil && p.pool != nil { p.pool.Close() } }
func (p *Postgres) Ping(ctx context.Context) error { return p.pool.Ping(ctx) }

// IsGuildApproved is the central bot's allowlist lookup. Callers must fail
// closed when this returns an error.
func (p *Postgres) IsGuildApproved(ctx context.Context, guildID string) (bool,error) {
	var approved bool
	err:=p.pool.QueryRow(ctx,`select approved and installed from public.bot_guilds where guild_id=$1`,guildID).Scan(&approved)
	if err!=nil{return false,fmt.Errorf("check approved guild: %w",err)}
	return approved,nil
}
