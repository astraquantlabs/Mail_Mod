package storage

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/astraquantlabs/Program_bot-/internal/domain"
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

// SyncDiscordMemberships replaces only Discord-derived memberships. Manually
// assigned dashboard staff memberships are preserved.
func(p *Postgres)SyncDiscordMemberships(ctx context.Context,userID,discordUserID string,guilds []domain.DiscordGuild)error{
	tx,err:=p.pool.Begin(ctx);if err!=nil{return err};defer tx.Rollback(ctx)
	if _,err=tx.Exec(ctx,`delete from public.guild_memberships where user_id=$1 and source='discord'`,userID);err!=nil{return fmt.Errorf("clear stale Discord memberships: %w",err)}
	for _,g:=range guilds{
		if !g.CanManage{continue}
		role:="administrator";if g.Owner{role="owner"}
		_,err=tx.Exec(ctx,`insert into public.guild_memberships(user_id,guild_id,discord_user_id,role,can_manage,source,verified_at)
			select $1,bg.guild_id,$2,$3,true,'discord',now() from public.bot_guilds bg
			where bg.guild_id=$4 and bg.approved=true and bg.installed=true
			on conflict(user_id,guild_id) do update set discord_user_id=excluded.discord_user_id,
			role=case when public.guild_memberships.source='manual' then public.guild_memberships.role else excluded.role end,
			can_manage=case when public.guild_memberships.source='manual' then public.guild_memberships.can_manage else true end,
			verified_at=now()`,userID,discordUserID,role,g.ID)
		if err!=nil{return fmt.Errorf("sync guild membership %s: %w",g.ID,err)}
	}
	return tx.Commit(ctx)
}
func(p *Postgres)ListDashboardGuilds(ctx context.Context,userID string,globalOwner bool)([]domain.GuildSummary,error){
	query:=`select guild_id,guild_name from public.bot_guilds where approved=true and installed=true order by guild_name`
	args:=[]any{}
	if !globalOwner{query=`select bg.guild_id,bg.guild_name from public.bot_guilds bg join public.guild_memberships gm on gm.guild_id=bg.guild_id where gm.user_id=$1 and gm.can_manage=true and bg.approved=true and bg.installed=true order by bg.guild_name`;args=append(args,userID)}
	rows,err:=p.pool.Query(ctx,query,args...);if err!=nil{return nil,fmt.Errorf("list manageable guilds: %w",err)};defer rows.Close()
	var result []domain.GuildSummary
	for rows.Next(){var g domain.GuildSummary;if err:=rows.Scan(&g.ID,&g.Name);err!=nil{return nil,err};result=append(result,g)}
	if err:=rows.Err();err!=nil{return nil,err};return result,nil
}
