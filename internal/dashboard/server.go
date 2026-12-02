package dashboard

import (
	"context"
	"embed"
	"html/template"
	"net/http"
	"encoding/json"
	"io"
	"strings"
	"github.com/astraquantlabs/Program_bot-/internal/automod"
	"github.com/astraquantlabs/Program_bot-/internal/domain"
)

//go:embed static/*
var staticFiles embed.FS

type Identity struct { UserID string; DiscordUserID string; GlobalOwner bool; AccessToken string; DiscordAccessToken string }
type Authenticator interface { Authenticate(http.ResponseWriter,*http.Request)(Identity,error) }
type GuildAuthorizer interface { CanManageGuild(context.Context,string,string)(bool,error) }
type GuildDirectory interface { SyncDiscordMemberships(context.Context,string,string,[]domain.DiscordGuild)error; ListDashboardGuilds(context.Context,string,bool)([]domain.GuildSummary,error) }
type OwnerDashboardStore interface { ListApprovedGuilds(context.Context)([]domain.GuildSummary,error); ListApplicationSummaries(context.Context)([]domain.ApplicationSummary,error); ListAuditSummaries(context.Context)([]domain.AuditSummary,error) }
type DiscordGuildLister interface { ListDiscordGuilds(context.Context,string)([]domain.DiscordGuild,error) }
type Server struct { auth Authenticator; guilds GuildAuthorizer; directory GuildDirectory; settings SettingsStore; automod AutoModStore; ownerData OwnerDashboardStore; template *template.Template }
type pageData struct { Title string; Description string; User Identity; Active string; Links []navLink; Servers []domain.GuildSummary; Applications []domain.ApplicationSummary; Audits []domain.AuditSummary; GuildID string; ShowSettingsEditor bool }
type navLink struct { Label string; URL string }

var ownerLinks=[]navLink{{"Overview","/owner"},{"Applications","/owner/applications"},{"Approved servers","/owner/servers"},{"Runtime health","/owner/runtime"},{"Global settings","/owner/settings"},{"Audit log","/owner/audit"}}
var guildNav=[]navLink{{"Server overview","overview"},{"Member and staff commands","commands"},{"Programming tools","programming"},{"Community features","community"},{"Roles and welcome","roles"},{"Moderation","moderation"},{"AutoMod","automod"},{"Anti-nuke and raid protection","security"},{"Modmail and tickets","modmail"},{"Logs and history","logs"},{"Staff permissions","staff"},{"Server configuration","settings"}}
var guildPages=map[string]string{"overview":"Server overview","commands":"Member and staff commands","programming":"Programming tools","community":"Community features","roles":"Roles and welcome","moderation":"Moderation","automod":"AutoMod","security":"Anti-nuke and raid protection","modmail":"Modmail and tickets","logs":"Logs and history","staff":"Staff permissions","settings":"Server configuration"}
var shell=template.Must(template.New("shell").Parse(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{{.Title}} · Programming Bot</title><link rel="stylesheet" href="/static/style.css"></head><body><div class="wrap"><header class="top"><div class="brand">Programming Bot <span class="pill">Private edition</span></div><div>{{if .User.DiscordUserID}}Discord · {{.User.DiscordUserID}}{{else}}Dashboard{{end}}</div></header><div class="layout"><nav>{{range .Links}}<a href="{{.URL}}" class="{{if eq $.Active .URL}}active{{end}}">{{.Label}}</a>{{end}}</nav><main><h1>{{.Title}}</h1><p>{{.Description}}</p>{{if .Servers}}<div class="servers">{{range .Servers}}<a class="server-card" href="/guilds/{{.ID}}/overview"><strong>{{.Name}}</strong><small>{{.ID}}</small></a>{{end}}</div>{{end}}{{if .Applications}}<h2>Applications</h2><table><thead><tr><th>Server</th><th>Applicant</th><th>Members (claimed / verified)</th><th>Status</th><th>Created</th></tr></thead><tbody>{{range .Applications}}<tr><td>{{.GuildName}}<br><small>{{.GuildID}}</small></td><td>{{.ApplicantDiscordID}}</td><td>{{.ClaimedMembers}} / {{.VerifiedMembers}}</td><td>{{.Status}}</td><td>{{.CreatedAt}}</td></tr>{{end}}</tbody></table>{{end}}{{if .Audits}}<h2>Recent audit events</h2><table><thead><tr><th>Event</th><th>Guild</th><th>Actor</th><th>Time</th></tr></thead><tbody>{{range .Audits}}<tr><td>{{.EventType}}</td><td>{{.GuildID}}</td><td>{{.ActorDiscordID}}</td><td>{{.CreatedAt}}</td></tr>{{end}}</tbody></table>{{end}}{{if .ShowSettingsEditor}}<section data-guild-settings data-guild-id="{{.GuildID}}"><h2>Server settings</h2><p class="muted">This editor reads and updates only this server's settings. Database row-level security independently checks your account's access.</p><textarea id="settings-json" spellcheck="false" aria-label="Server settings JSON">{}</textarea><button id="save-settings">Save settings</button><p id="settings-status" role="status"></p></section>{{end}}<p class="pill">Protected dashboard · Supabase authentication and guild authorization required.</p></main></div></div><script src="/static/app.js" defer></script></body></html>`))
func New(auth Authenticator,guilds GuildAuthorizer,directory GuildDirectory,settings SettingsStore,ownerData OwnerDashboardStore,autoModStores ...AutoModStore)*Server{
	var autoMod AutoModStore
	if len(autoModStores)>0 { autoMod=autoModStores[0] }
	return &Server{auth:auth,guilds:guilds,directory:directory,settings:settings,automod:autoMod,ownerData:ownerData,template:shell}
}
func(s *Server)Handler()http.Handler{
	mux:=http.NewServeMux()
	mux.Handle("GET /static/",http.FileServer(http.FS(staticFiles)))
	mux.HandleFunc("GET /healthz",func(w http.ResponseWriter,r *http.Request){w.Header().Set("Content-Type","text/plain; charset=utf-8");w.WriteHeader(200);_,_=w.Write([]byte("ok"))})
	mux.HandleFunc("GET /",s.home)
	mux.HandleFunc("GET /auth/login",func(w http.ResponseWriter,r *http.Request){if a,ok:=s.auth.(*SupabaseAuth);ok{a.Login(w,r);return};http.Error(w,"Authentication is not configured.",503)})
	mux.HandleFunc("GET /auth/callback",func(w http.ResponseWriter,r *http.Request){if a,ok:=s.auth.(*SupabaseAuth);ok{a.Callback(w,r);return};http.Error(w,"Authentication is not configured.",503)})
	mux.HandleFunc("POST /auth/logout",func(w http.ResponseWriter,r *http.Request){if a,ok:=s.auth.(*SupabaseAuth);ok{if !a.ValidateCSRF(r){http.Error(w,"CSRF validation failed.",http.StatusForbidden);return};a.Logout(w,r);return};http.Redirect(w,r,"/",303)})
	mux.HandleFunc("GET /dashboard",s.dashboardHome)
	mux.HandleFunc("GET /api/guilds/{guildID}/settings",s.getGuildSettings)
	mux.HandleFunc("PATCH /api/guilds/{guildID}/settings",s.patchGuildSettings)
	mux.HandleFunc("GET /api/guilds/{guildID}/automod",s.getAutoModConfig)
	mux.HandleFunc("PUT /api/guilds/{guildID}/automod",s.updateAutoModConfig)
	mux.HandleFunc("GET /guilds/{guildID}/automod",s.autoModPage)
	mux.HandleFunc("GET /owner",s.ownerPage("Overview","Global bot ownership and operational summary.","/owner"))
	mux.HandleFunc("GET /owner/{page}",s.ownerDynamic)
	mux.HandleFunc("GET /guilds/{guildID}/{page}",s.guildPage)
	return securityHeaders(mux)
}
func(s *Server)home(w http.ResponseWriter,r *http.Request){if r.URL.Path!="/" {http.NotFound(w,r);return};s.render(w,pageData{Title:"Programming Bot Dashboard",Description:"A centrally managed Discord bot with isolated per-server configuration.",Links:[]navLink{{"Sign in with Discord","/auth/login"}}})}
func(s *Server)identity(w http.ResponseWriter,r *http.Request)(Identity,bool){if s.auth==nil{http.Error(w,"Authentication is not configured. Access denied.",503);return Identity{},false};if a,ok:=s.auth.(*SupabaseAuth);ok{a.EnsureCSRF(w,r)};user,err:=s.auth.Authenticate(w,r);if err!=nil||user.UserID==""{http.Error(w,"Authentication required.",401);return Identity{},false};return user,true}
func(s *Server)dashboardHome(w http.ResponseWriter,r *http.Request){user,ok:=s.identity(w,r);if !ok{return};if s.directory==nil{http.Error(w,"Guild directory is unavailable.",503);return};if !user.GlobalOwner{provider,ok:=s.auth.(DiscordGuildLister);if !ok{http.Error(w,"Discord guild discovery is unavailable.",503);return};guilds,err:=provider.ListDiscordGuilds(r.Context(),user.DiscordAccessToken);if err!=nil{http.Error(w,"Unable to refresh your Discord server permissions. Sign in again.",401);return};if err:=s.directory.SyncDiscordMemberships(r.Context(),user.UserID,user.DiscordUserID,guilds);err!=nil{http.Error(w,"Unable to synchronize server permissions.",503);return}};guilds,err:=s.directory.ListDashboardGuilds(r.Context(),user.UserID,user.GlobalOwner);if err!=nil{http.Error(w,"Unable to load manageable servers.",503);return};s.render(w,pageData{Title:"Your servers",Description:"Choose a server to manage. Each server has independent settings and permissions.",User:user,Servers:guilds})}
func(s *Server)ownerPage(title,description,active string)http.HandlerFunc{return func(w http.ResponseWriter,r *http.Request){user,ok:=s.identity(w,r);if !ok{return};if !user.GlobalOwner{http.Error(w,"Forbidden.",403);return};s.render(w,pageData{Title:title,Description:description,User:user,Active:active,Links:ownerLinks})}}
func(s *Server)ownerDynamic(w http.ResponseWriter,r *http.Request){
	page:=r.PathValue("page")
	titles:=map[string]string{"applications":"Applications","servers":"Approved servers","runtime":"Runtime health","settings":"Global settings","audit":"Audit log"}
	title,ok:=titles[page];if !ok{http.NotFound(w,r);return}
	user,ok:=s.identity(w,r);if !ok{return};if !user.GlobalOwner{http.Error(w,"Forbidden.",403);return}
	data:=pageData{Title:title,Description:"Global owner-only controls and records.",User:user,Active:"/owner/"+page,Links:ownerLinks}
	if s.ownerData==nil{http.Error(w,"Owner dashboard data is unavailable.",503);return}
	var err error
	switch page{
	case "applications": data.Applications,err=s.ownerData.ListApplicationSummaries(r.Context())
	case "servers": data.Servers,err=s.ownerData.ListApprovedGuilds(r.Context())
	case "audit": data.Audits,err=s.ownerData.ListAuditSummaries(r.Context())
	case "runtime": data.Description="Runtime overview. Health endpoint: /healthz. Deployment and live diagnostics are not enabled in this development build."
	case "settings": data.Description="Global settings are loaded from protected runtime environment variables. Secrets are never editable in the dashboard."
	}
	if err!=nil{http.Error(w,"Unable to load owner dashboard data.",503);return}
	s.render(w,data)
}
func(s *Server)guildPage(w http.ResponseWriter,r *http.Request){guildID:=r.PathValue("guildID");if !validSnowflake(guildID){http.Error(w,"Invalid server ID.",400);return};page:=r.PathValue("page");title,ok:=guildPages[page];if !ok{http.NotFound(w,r);return};user,ok:=s.identity(w,r);if !ok{return};if !user.GlobalOwner{if s.guilds==nil{http.Error(w,"Guild authorization unavailable.",503);return};allowed,err:=s.guilds.CanManageGuild(r.Context(),user.UserID,guildID);if err!=nil||!allowed{http.Error(w,"You cannot manage this server.",403);return}};links:=make([]navLink,0,len(guildNav));for _,item:=range guildNav{links=append(links,navLink{item.Label,"/guilds/"+guildID+"/"+item.URL})};s.render(w,pageData{Title:title,Description:"Settings and tools for Discord server "+guildID+".",User:user,Active:r.URL.Path,Links:links,GuildID:guildID,ShowSettingsEditor:page=="settings"})}
func(s *Server)render(w http.ResponseWriter,data pageData){w.Header().Set("Content-Type","text/html; charset=utf-8");if err:=s.template.Execute(w,data);err!=nil{http.Error(w,"Page rendering failed.",500)}}
func validSnowflake(value string)bool{if len(value)<17||len(value)>20{return false};for _,r:=range value{if r<'0'||r>'9'{return false}};return true}
func securityHeaders(next http.Handler)http.Handler{return http.HandlerFunc(func(w http.ResponseWriter,r *http.Request){w.Header().Set("X-Content-Type-Options","nosniff");w.Header().Set("X-Frame-Options","DENY");w.Header().Set("Referrer-Policy","strict-origin-when-cross-origin");w.Header().Set("Content-Security-Policy","default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");if strings.Contains(r.URL.Path,".."){http.Error(w,"Bad request.",400);return};next.ServeHTTP(w,r)})}

func(s *Server)authorizeGuild(w http.ResponseWriter,r *http.Request,user Identity,guildID string)bool{
	if !validSnowflake(guildID){http.Error(w,"Invalid server ID.",400);return false}
	if user.GlobalOwner{return true}
	if s.guilds==nil{http.Error(w,"Guild authorization unavailable.",503);return false}
	allowed,err:=s.guilds.CanManageGuild(r.Context(),user.UserID,guildID)
	if err!=nil||!allowed{http.Error(w,"You cannot manage this server.",403);return false}
	return true
}
func(s *Server)getGuildSettings(w http.ResponseWriter,r *http.Request){
	user,ok:=s.identity(w,r);if !ok{return}
	guildID:=r.PathValue("guildID");if !s.authorizeGuild(w,r,user,guildID){return}
	if s.settings==nil{http.Error(w,"Settings service unavailable.",503);return}
	result,err:=s.settings.GetGuildSettings(r.Context(),user.AccessToken,guildID)
	if err!=nil{http.Error(w,"Settings could not be loaded. Access may be denied by database policies.",403);return}
	w.Header().Set("Content-Type","application/json");w.Header().Set("Cache-Control","no-store")
	_ = json.NewEncoder(w).Encode(result)
}
func(s *Server)patchGuildSettings(w http.ResponseWriter,r *http.Request){
	user,ok:=s.identity(w,r);if !ok{return}
	guildID:=r.PathValue("guildID");if !s.authorizeGuild(w,r,user,guildID){return}
	auth,ok:=s.auth.(*SupabaseAuth);if !ok||!auth.ValidateCSRF(r){http.Error(w,"CSRF validation failed.",http.StatusForbidden);return}
	if s.settings==nil{http.Error(w,"Settings service unavailable.",503);return}
	var input struct{Settings json.RawMessage `json:"settings"`}
	decoder:=json.NewDecoder(io.LimitReader(r.Body,64<<10));decoder.DisallowUnknownFields()
	if err:=decoder.Decode(&input);err!=nil||len(input.Settings)==0||!json.Valid(input.Settings)||input.Settings[0]!='{'{http.Error(w,"Invalid settings payload.",400);return}
	result,err:=s.settings.UpdateGuildSettings(r.Context(),user.AccessToken,guildID,input.Settings)
	if err!=nil{http.Error(w,"Settings update rejected by database authorization or validation.",403);return}
	w.Header().Set("Content-Type","application/json");w.Header().Set("Cache-Control","no-store")
	_ = json.NewEncoder(w).Encode(result)
}


func (s *Server) autoModPage(w http.ResponseWriter, r *http.Request) {
	user, ok := s.identity(w, r)
	if !ok {
		return
	}
	guildID := r.PathValue("guildID")
	if !s.authorizeGuild(w, r, user, guildID) {
		return
	}
	if s.automod == nil {
		http.Error(w, "AutoMod settings service is unavailable.", http.StatusServiceUnavailable)
		return
	}
	cfg, err := s.automod.GetAutoModConfig(r.Context(), user.AccessToken, guildID)
	if err != nil {
		http.Error(w, "AutoMod settings could not be loaded.", http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	if err := RenderAutoModPage(w, guildID, cfg); err != nil {
		http.Error(w, "AutoMod page rendering failed.", http.StatusInternalServerError)
	}
}

func (s *Server) getAutoModConfig(w http.ResponseWriter, r *http.Request) {
	user, ok := s.identity(w, r)
	if !ok {
		return
	}
	guildID := r.PathValue("guildID")
	if !s.authorizeGuild(w, r, user, guildID) {
		return
	}
	if s.automod == nil {
		http.Error(w, "AutoMod settings service is unavailable.", http.StatusServiceUnavailable)
		return
	}
	cfg, err := s.automod.GetAutoModConfig(r.Context(), user.AccessToken, guildID)
	if err != nil {
		http.Error(w, "AutoMod settings could not be loaded.", http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(cfg)
}

func (s *Server) updateAutoModConfig(w http.ResponseWriter, r *http.Request) {
	user, ok := s.identity(w, r)
	if !ok {
		return
	}
	guildID := r.PathValue("guildID")
	if !s.authorizeGuild(w, r, user, guildID) {
		return
	}
	auth, ok := s.auth.(*SupabaseAuth)
	if !ok || !auth.ValidateCSRF(r) {
		http.Error(w, "CSRF validation failed.", http.StatusForbidden)
		return
	}
	if s.automod == nil {
		http.Error(w, "AutoMod settings service is unavailable.", http.StatusServiceUnavailable)
		return
	}
	var cfg automod.Config
	decoder := json.NewDecoder(io.LimitReader(r.Body, 64<<10))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&cfg); err != nil {
		http.Error(w, "Invalid AutoMod settings payload.", http.StatusBadRequest)
		return
	}
	if err := automod.ValidateConfig(cfg); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	saved, err := s.automod.UpdateAutoModConfig(r.Context(), user.AccessToken, guildID, user.UserID, cfg)
	if err != nil {
		http.Error(w, "AutoMod update rejected by database authorization or validation.", http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(saved)
}
