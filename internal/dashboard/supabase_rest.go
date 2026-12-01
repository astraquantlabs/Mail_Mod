package dashboard

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

type GuildSettings struct {
	GuildID string `json:"guild_id"`
	Settings json.RawMessage `json:"settings"`
	Revision int64 `json:"revision"`
	UpdatedAt time.Time `json:"updated_at"`
}
type SettingsStore interface {
	GetGuildSettings(context.Context,string,string)(GuildSettings,error)
	UpdateGuildSettings(context.Context,string,string,json.RawMessage)(GuildSettings,error)
}
type SupabaseREST struct { baseURL string; publishableKey string; client *http.Client }
func NewSupabaseREST(baseURL,publishableKey string)*SupabaseREST{return &SupabaseREST{baseURL:strings.TrimRight(baseURL,"/"),publishableKey:publishableKey,client:&http.Client{Timeout:10*time.Second}}}
func(s *SupabaseREST)request(ctx context.Context,method,guildID,accessToken string,body io.Reader)(*http.Response,error){
	q:=url.Values{};q.Set("guild_id","eq."+guildID);q.Set("select","guild_id,settings,revision,updated_at")
	endpoint:=s.baseURL+"/rest/v1/guild_settings?"+q.Encode()
	req,err:=http.NewRequestWithContext(ctx,method,endpoint,body);if err!=nil{return nil,err}
	req.Header.Set("apikey",s.publishableKey);req.Header.Set("Authorization","Bearer "+accessToken);req.Header.Set("Accept","application/json")
	if body!=nil{req.Header.Set("Content-Type","application/json")}
	return s.client.Do(req)
}
func(s *SupabaseREST)GetGuildSettings(ctx context.Context,accessToken,guildID string)(GuildSettings,error){
	resp,err:=s.request(ctx,http.MethodGet,guildID,accessToken,nil);if err!=nil{return GuildSettings{},err};defer resp.Body.Close()
	if resp.StatusCode!=http.StatusOK{return GuildSettings{},fmt.Errorf("Supabase settings read returned HTTP %d",resp.StatusCode)}
	var rows []GuildSettings;if err:=json.NewDecoder(io.LimitReader(resp.Body,1<<20)).Decode(&rows);err!=nil{return GuildSettings{},err}
	if len(rows)==0{return GuildSettings{},fmt.Errorf("guild settings not found or access denied")}
	return rows[0],nil
}
func(s *SupabaseREST)UpdateGuildSettings(ctx context.Context,accessToken,guildID string,settings json.RawMessage)(GuildSettings,error){
	if !json.Valid(settings)||len(settings)==0||settings[0]!='{'{return GuildSettings{},fmt.Errorf("settings must be a JSON object")}
	body,_:=json.Marshal(map[string]json.RawMessage{"settings":settings})
	resp,err:=s.request(ctx,http.MethodPatch,guildID,accessToken,bytes.NewReader(body));if err!=nil{return GuildSettings{},err};defer resp.Body.Close()
	if resp.StatusCode!=http.StatusOK&&resp.StatusCode!=http.StatusNoContent{return GuildSettings{},fmt.Errorf("Supabase settings update returned HTTP %d",resp.StatusCode)}
	if resp.StatusCode==http.StatusNoContent{return s.GetGuildSettings(ctx,accessToken,guildID)}
	var rows []GuildSettings;if err:=json.NewDecoder(io.LimitReader(resp.Body,1<<20)).Decode(&rows);err!=nil{return GuildSettings{},err}
	if len(rows)==0{return GuildSettings{},fmt.Errorf("settings update did not affect an authorized row")}
	return rows[0],nil
}
