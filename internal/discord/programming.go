package discord

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"io"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

const discordEpoch int64=1420070400000

func RegisterProgrammingCommands(r *Registry)error{
	commands:=[]Command{
		{Name:"json",Aliases:[]string{"jsonformat"},Description:"Validate and pretty-print JSON.",Usage:"!json { ... }",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			raw:=strings.TrimSpace(strings.Join(args," "));if raw==""{_,err:=s.ChannelMessageSend(m.ChannelID,"Provide JSON after the command.");return err}
			var value any;if err:=json.Unmarshal([]byte(raw),&value);err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"Invalid JSON: "+err.Error());return sendErr}
			formatted,err:=json.MarshalIndent(value,"","  ");if err!=nil{return err}
			output:=string(formatted);if len(output)>1800{output=output[:1800]+"\n... output truncated"}
			output=strings.ReplaceAll(output,"```","``\u200b`")
			_,err=s.ChannelMessageSend(m.ChannelID,"```json\n"+output+"\n```");return err
		}},
		{Name:"snowflake",Aliases:[]string{"snowflakeinfo"},Description:"Decode a Discord snowflake timestamp.",Usage:"!snowflake [ID]",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)!=1{_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !snowflake [Discord ID]");return err}
			id,err:=strconv.ParseUint(strings.Trim(args[0],"<@!#>"),10,64);if err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"That is not a valid Discord snowflake.");return sendErr}
			ms:=int64(id>>22)+discordEpoch;created:=time.UnixMilli(ms).UTC()
			embed:=&discordgo.MessageEmbed{Title:"Discord snowflake",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"ID",Value:fmt.Sprint(id),Inline:false},{Name:"Created (UTC)",Value:created.Format(time.RFC3339),Inline:true},{Name:"Timestamp",Value:fmt.Sprint(ms),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"serverinfo",Aliases:[]string{"guildinfo"},Description:"Show information about this Discord server.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			guild,err:=s.Guild(m.GuildID);if err!=nil{return err}
			embed:=&discordgo.MessageEmbed{Title:guild.Name,Description:"Server information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"Server ID",Value:guild.ID,Inline:true},{Name:"Owner ID",Value:guild.OwnerID,Inline:true},{Name:"Members (cached)",Value:fmt.Sprint(guild.MemberCount),Inline:true},{Name:"Channels",Value:fmt.Sprint(len(guild.Channels)),Inline:true},{Name:"Roles",Value:fmt.Sprint(len(guild.Roles)),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"userinfo",Aliases:[]string{"user"},Description:"Show basic Discord account information.",Usage:"!userinfo [mention or ID]",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			id:=m.Author.ID;if len(args)>0{id=cleanDiscordID(args[0])}
			user,err:=s.User(id);if err!=nil{return err}
			created:=time.UnixMilli(int64(mustSnowflake(id)>>22)+discordEpoch).UTC()
			embed:=&discordgo.MessageEmbed{Title:user.Username,Description:"Discord user information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"User ID",Value:user.ID,Inline:true},{Name:"Bot account",Value:fmt.Sprint(user.Bot),Inline:true},{Name:"Account created (UTC)",Value:created.Format(time.RFC3339),Inline:false}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},

		,{Name:"pypi",Description:"Look up a Python package on PyPI.",Usage:"!pypi [package name]",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)!=1||!regexp.MustCompile(`^[A-Za-z0-9._-]{1,100}package discord

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"io"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

const discordEpoch int64=1420070400000

func RegisterProgrammingCommands(r *Registry)error{
	commands:=[]Command{
		{Name:"json",Aliases:[]string{"jsonformat"},Description:"Validate and pretty-print JSON.",Usage:"!json { ... }",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			raw:=strings.TrimSpace(strings.Join(args," "));if raw==""{_,err:=s.ChannelMessageSend(m.ChannelID,"Provide JSON after the command.");return err}
			var value any;if err:=json.Unmarshal([]byte(raw),&value);err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"Invalid JSON: "+err.Error());return sendErr}
			formatted,err:=json.MarshalIndent(value,"","  ");if err!=nil{return err}
			output:=string(formatted);if len(output)>1800{output=output[:1800]+"\n... output truncated"}
			output=strings.ReplaceAll(output,"```","``\u200b`")
			_,err=s.ChannelMessageSend(m.ChannelID,"```json\n"+output+"\n```");return err
		}},
		{Name:"snowflake",Aliases:[]string{"snowflakeinfo"},Description:"Decode a Discord snowflake timestamp.",Usage:"!snowflake [ID]",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)!=1{_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !snowflake [Discord ID]");return err}
			id,err:=strconv.ParseUint(strings.Trim(args[0],"<@!#>"),10,64);if err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"That is not a valid Discord snowflake.");return sendErr}
			ms:=int64(id>>22)+discordEpoch;created:=time.UnixMilli(ms).UTC()
			embed:=&discordgo.MessageEmbed{Title:"Discord snowflake",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"ID",Value:fmt.Sprint(id),Inline:false},{Name:"Created (UTC)",Value:created.Format(time.RFC3339),Inline:true},{Name:"Timestamp",Value:fmt.Sprint(ms),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"serverinfo",Aliases:[]string{"guildinfo"},Description:"Show information about this Discord server.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			guild,err:=s.Guild(m.GuildID);if err!=nil{return err}
			embed:=&discordgo.MessageEmbed{Title:guild.Name,Description:"Server information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"Server ID",Value:guild.ID,Inline:true},{Name:"Owner ID",Value:guild.OwnerID,Inline:true},{Name:"Members (cached)",Value:fmt.Sprint(guild.MemberCount),Inline:true},{Name:"Channels",Value:fmt.Sprint(len(guild.Channels)),Inline:true},{Name:"Roles",Value:fmt.Sprint(len(guild.Roles)),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"userinfo",Aliases:[]string{"user"},Description:"Show basic Discord account information.",Usage:"!userinfo [mention or ID]",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			id:=m.Author.ID;if len(args)>0{id=cleanDiscordID(args[0])}
			user,err:=s.User(id);if err!=nil{return err}
			created:=time.UnixMilli(int64(mustSnowflake(id)>>22)+discordEpoch).UTC()
			embed:=&discordgo.MessageEmbed{Title:user.Username,Description:"Discord user information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"User ID",Value:user.ID,Inline:true},{Name:"Bot account",Value:fmt.Sprint(user.Bot),Inline:true},{Name:"Account created (UTC)",Value:created.Format(time.RFC3339),Inline:false}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
).MatchString(args[0]){_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !pypi [valid package name]");return err}
			client:=&http.Client{Timeout:7*time.Second};req,err:=http.NewRequestWithContext(ctx,http.MethodGet,"https://pypi.org/pypi/"+args[0]+"/json",nil);if err!=nil{return err}
			resp,err:=client.Do(req);if err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"PyPI lookup is temporarily unavailable.");return sendErr};defer resp.Body.Close()
			if resp.StatusCode!=http.StatusOK{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"Package not found on PyPI.");return sendErr}
			var result struct{Info struct{Name string `json:"name"`;Version string `json:"version"`;Summary string `json:"summary"`;ProjectURL string `json:"project_url"`;HomePage string `json:"home_page"`} `json:"info"`}
			if err:=json.NewDecoder(io.LimitReader(resp.Body,1<<20)).Decode(&result);err!=nil{return err}
			summary:=result.Info.Summary;if len(summary)>900{summary=summary[:900]+"..."}
			url:=result.Info.ProjectURL;if url==""{url=result.Info.HomePage}
			embed:=&discordgo.MessageEmbed{Title:result.Info.Name,URL:"https://pypi.org/project/"+result.Info.Name+"/",Description:summary,Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"Latest version",Value:result.Info.Version,Inline:true},{Name:"Project",Value:url,Inline:false}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}}
		,{Name:"pep",Description:"Open a Python Enhancement Proposal by number.",Usage:"!pep [number]",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)!=1||!regexp.MustCompile(`^[0-9]{1,5}package discord

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"io"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

const discordEpoch int64=1420070400000

func RegisterProgrammingCommands(r *Registry)error{
	commands:=[]Command{
		{Name:"json",Aliases:[]string{"jsonformat"},Description:"Validate and pretty-print JSON.",Usage:"!json { ... }",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			raw:=strings.TrimSpace(strings.Join(args," "));if raw==""{_,err:=s.ChannelMessageSend(m.ChannelID,"Provide JSON after the command.");return err}
			var value any;if err:=json.Unmarshal([]byte(raw),&value);err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"Invalid JSON: "+err.Error());return sendErr}
			formatted,err:=json.MarshalIndent(value,"","  ");if err!=nil{return err}
			output:=string(formatted);if len(output)>1800{output=output[:1800]+"\n... output truncated"}
			output=strings.ReplaceAll(output,"```","``\u200b`")
			_,err=s.ChannelMessageSend(m.ChannelID,"```json\n"+output+"\n```");return err
		}},
		{Name:"snowflake",Aliases:[]string{"snowflakeinfo"},Description:"Decode a Discord snowflake timestamp.",Usage:"!snowflake [ID]",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)!=1{_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !snowflake [Discord ID]");return err}
			id,err:=strconv.ParseUint(strings.Trim(args[0],"<@!#>"),10,64);if err!=nil{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"That is not a valid Discord snowflake.");return sendErr}
			ms:=int64(id>>22)+discordEpoch;created:=time.UnixMilli(ms).UTC()
			embed:=&discordgo.MessageEmbed{Title:"Discord snowflake",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"ID",Value:fmt.Sprint(id),Inline:false},{Name:"Created (UTC)",Value:created.Format(time.RFC3339),Inline:true},{Name:"Timestamp",Value:fmt.Sprint(ms),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"serverinfo",Aliases:[]string{"guildinfo"},Description:"Show information about this Discord server.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			guild,err:=s.Guild(m.GuildID);if err!=nil{return err}
			embed:=&discordgo.MessageEmbed{Title:guild.Name,Description:"Server information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"Server ID",Value:guild.ID,Inline:true},{Name:"Owner ID",Value:guild.OwnerID,Inline:true},{Name:"Members (cached)",Value:fmt.Sprint(guild.MemberCount),Inline:true},{Name:"Channels",Value:fmt.Sprint(len(guild.Channels)),Inline:true},{Name:"Roles",Value:fmt.Sprint(len(guild.Roles)),Inline:true}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
		{Name:"userinfo",Aliases:[]string{"user"},Description:"Show basic Discord account information.",Usage:"!userinfo [mention or ID]",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			id:=m.Author.ID;if len(args)>0{id=cleanDiscordID(args[0])}
			user,err:=s.User(id);if err!=nil{return err}
			created:=time.UnixMilli(int64(mustSnowflake(id)>>22)+discordEpoch).UTC()
			embed:=&discordgo.MessageEmbed{Title:user.Username,Description:"Discord user information",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"User ID",Value:user.ID,Inline:true},{Name:"Bot account",Value:fmt.Sprint(user.Bot),Inline:true},{Name:"Account created (UTC)",Value:created.Format(time.RFC3339),Inline:false}}}
			_,err=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
).MatchString(args[0]){_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !pep [PEP number]");return err}
			_,err:=s.ChannelMessageSend(m.ChannelID,"Python Enhancement Proposal "+args[0]+": https://peps.python.org/pep-"+fmt.Sprintf("%04s",args[0])+"/");return err
		}}
		,{Name:"docs",Aliases:[]string{"pythondocs"},Description:"Link to the official Python documentation.",Category:"Programming",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			_,err:=s.ChannelMessageSend(m.ChannelID,"Official Python documentation: https://docs.python.org/3/");return err
		}}
		,{Name:"discordid",Description:"Display a Discord user's ID.",Usage:"!discordid [mention or ID]",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			id:=m.Author.ID;if len(args)>0{id=cleanDiscordID(args[0])};if !validSnowflake(id){_,err:=s.ChannelMessageSend(m.ChannelID,"Provide a valid Discord mention or ID.");return err}
			_,err:=s.ChannelMessageSend(m.ChannelID,"Discord ID: "+id);return err
		}}
	}
	for _,cmd:=range commands{if err:=r.Register(cmd);err!=nil{return err}}
	return nil
}
func cleanDiscordID(value string)string{return strings.Trim(value,"<@!#>")}
func mustSnowflake(value string)uint64{id,_:=strconv.ParseUint(value,10,64);return id}
