package discord

import (
	"context"
	"encoding/json"
	"fmt"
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
			_,err=s.ChannelMessageSend(m.ChannelID,"\`\`\`json\n"+output+"\n\`\`\`");return err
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
	}
	for _,cmd:=range commands{if err:=r.Register(cmd);err!=nil{return err}}
	return nil
}
func cleanDiscordID(value string)string{return strings.Trim(value,"<@!#>")}
func mustSnowflake(value string)uint64{id,_:=strconv.ParseUint(value,10,64);return id}
