package storage

import (
	"context"
	"fmt"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Postgres struct { pool *pgxpool.Pool }
func OpenPostgres(ctx context.Context,databaseURL string)(*Postgres,error){
	cfg,err:=pgxpool.ParseConfig(databaseURL);if err!=nil{return nil,fmt.Errorf("parse PostgreSQL configuration: %w",err)}
	cfg.MaxConns,cfg.MinConns=8,1
	pool,err:=pgxpool.NewWithConfig(ctx,cfg);if err!=nil{return nil,fmt.Errorf("create PostgreSQL pool: %w",err)}
	if err:=pool.Ping(ctx);err!=nil{pool.Close();return nil,fmt.Errorf("connect to PostgreSQL: %w",err)}
	return &Postgres{pool:pool},nil
}
func(p *Postgres)Close(){if p!=nil&&p.pool!=nil{p.pool.Close()}}
func(p *Postgres)Ping(ctx context.Context)error{return p.pool.Ping(ctx)}
func(p *Postgres)IsGuildApproved(ctx context.Context,guildID string)(bool,error){
	var approved bool
	err:=p.pool.QueryRow(ctx,`select approved and installed from public.bot_guilds where guild_id=$1`,guildID).Scan(&approved)
	if err!=nil{return false,fmt.Errorf("check approved guild: %w",err)}
	return approved,nil
}
func(p *Postgres)CanManageGuild(ctx context.Context,userID,guildID string)(bool,error){
	var allowed bool
	err:=p.pool.QueryRow(ctx,`select exists(select 1 from public.global_owners go where go.user_id=$1) or exists (
		select 1 from public.guild_memberships gm join public.bot_guilds bg on bg.guild_id=gm.guild_id
		where gm.user_id=$1 and gm.guild_id=$2 and gm.can_manage=true and bg.approved=true and bg.installed=true
	)`,userID,guildID).Scan(&allowed)
	if err!=nil{return false,fmt.Errorf("authorize guild management: %w",err)}
	return allowed,nil
}
