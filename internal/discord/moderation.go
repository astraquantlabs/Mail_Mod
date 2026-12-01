package discord

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

func RegisterModerationCommands(r *Registry,ownerID string)error{
	commands:=[]Command{
		{Name:"kick",Description:"Remove a member from this server.",Usage:"!kick @member [reason]",Category:"Moderation",StaffOnly:true,RequiredPermission:discordgo.PermissionKickMembers,Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)<1{_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !kick @member [reason]");return err}
			target:=cleanDiscordID(args[0]);if !validSnowflake(target){_,err:=s.ChannelMessageSend(m.ChannelID,"Provide a valid member mention or ID.");return err}
			if target==ownerID||target==m.Author.ID{_,err:=s.ChannelMessageSend(m.ChannelID,"That member cannot be kicked by this command.");return err}
			reason:="No reason provided";if len(args)>1{reason=strings.Join(args[1:]," ")};if len(reason)>512{reason=reason[:512]}
			if err:=s.GuildMemberDeleteWithReason(m.GuildID,target,reason);err!=nil{return err}
			_,err:=s.ChannelMessageSend(m.ChannelID,fmt.Sprintf("Member <@%s> was kicked. Reason: %s",target,reason));return err
		}},
		{Name:"ban",Description:"Ban a member from this server.",Usage:"!ban @member [reason]",Category:"Moderation",StaffOnly:true,RequiredPermission:discordgo.PermissionBanMembers,Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			if len(args)<1{_,err:=s.ChannelMessageSend(m.ChannelID,"Usage: !ban @member [reason]");return err}
			target:=cleanDiscordID(args[0]);if !validSnowflake(target){_,err:=s.ChannelMessageSend(m.ChannelID,"Provide a valid member mention or ID.");return err}
			if target==ownerID||target==m.Author.ID{_,err:=s.ChannelMessageSend(m.ChannelID,"That member cannot be banned by this command.");return err}
			reason:="No reason provided";if len(args)>1{reason=strings.Join(args[1:]," ")};if len(reason)>512{reason=reason[:512]}
			if err:=s.GuildBanCreateWithReason(m.GuildID,target,reason,0);err!=nil{return err}
			_,err:=s.ChannelMessageSend(m.ChannelID,fmt.Sprintf("Member <@%s> was banned. Reason: %s",target,reason));return err
		}},
		{Name:"purge",Aliases:[]string{"clear"},Description:"Bulk-delete recent messages in this channel.",Usage:"!purge [2-100]",Category:"Moderation",StaffOnly:true,RequiredPermission:discordgo.PermissionManageMessages,Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,args []string)error{
			limit:=50;if len(args)>0{value,err:=strconv.Atoi(args[0]);if err!=nil||value<2||value>100{_,sendErr:=s.ChannelMessageSend(m.ChannelID,"Choose a message count from 2 to 100.");return sendErr};limit=value}
			messages,err:=s.ChannelMessages(m.ChannelID,limit,"","","");if err!=nil{return err}
			ids:=make([]string,0,len(messages));for _,message:=range messages{if time.Since(message.Timestamp)<14*24*time.Hour{ids=append(ids,message.ID)}}
			if len(ids)==0{_,err:=s.ChannelMessageSend(m.ChannelID,"No eligible recent messages were found.");return err}
			if len(ids)==1{err=s.ChannelMessageDelete(m.ChannelID,ids[0])}else{err=s.ChannelMessagesBulkDelete(m.ChannelID,ids)}
			if err!=nil{return err}
			_,err=s.ChannelMessageSend(m.ChannelID,fmt.Sprintf("Deleted %d recent messages.",len(ids)));return err
		}},
	}
	for _,cmd:=range commands{if err:=r.Register(cmd);err!=nil{return err}}
	return nil
}
func validSnowflake(value string)bool{if len(value)<17||len(value)>20{return false};for _,r:=range value{if r<'0'||r>'9'{return false}};return true}
