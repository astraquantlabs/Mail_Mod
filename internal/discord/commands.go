package discord

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

type Command struct {
	Name string
	Aliases []string
	Description string
	Usage string
	Category string
	OwnerOnly bool
	StaffOnly bool
	RequiredPermission int64
	Handler func(context.Context,*discordgo.Session,*discordgo.MessageCreate,[]string) error
}
type Registry struct { prefix string; commands map[string]Command }
func NewRegistry(prefix string)*Registry{
	if prefix==""{prefix="!"}
	return &Registry{prefix:prefix,commands:make(map[string]Command)}
}
func(r *Registry)Register(command Command)error{
	name:=strings.ToLower(strings.TrimSpace(command.Name))
	if name==""||command.Handler==nil{return fmt.Errorf("command name and handler are required")}
	if _,ok:=r.commands[name];ok{return fmt.Errorf("command %q already registered",name)}
	command.Name=name
	for _,alias:=range command.Aliases{
		alias=strings.ToLower(strings.TrimSpace(alias))
		if alias!=""{if _,ok:=r.commands[alias];ok{return fmt.Errorf("command alias %q already registered",alias)}}
	}
	r.commands[name]=command
	for _,alias:=range command.Aliases{alias=strings.ToLower(strings.TrimSpace(alias));if alias!=""{r.commands[alias]=command}}
	return nil
}
func(r *Registry)HandleMessage(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate)error{
	if m==nil||m.Author==nil||m.Author.Bot||m.GuildID==""{return nil}
	content:=strings.TrimSpace(m.Content)
	if !strings.HasPrefix(content,r.prefix){return nil}
	fields:=strings.Fields(strings.TrimPrefix(content,r.prefix))
	if len(fields)==0{return nil}
	command,ok:=r.commands[strings.ToLower(fields[0])]
	if !ok{return nil}
	if command.OwnerOnly&&m.Author.ID!=ownerIDFromContext(ctx){
		_,_ = s.ChannelMessageSend(m.ChannelID,"This command is restricted to the bot owner.");return nil
	}
	if command.StaffOnly||command.RequiredPermission!=0{
		permissions,err:=s.State.UserChannelPermissions(m.Author.ID,m.ChannelID)
		required:=command.RequiredPermission;if required==0{required=discordgo.PermissionManageGuild}
		if err!=nil||permissions&required!=required{_,_ = s.ChannelMessageSend(m.ChannelID,"You do not have the required Discord permissions for this command.");return nil}
	}
	handlerCtx,cancel:=context.WithTimeout(ctx,15*time.Second);defer cancel()
	return command.Handler(handlerCtx,s,m,fields[1:])
}
type ownerContextKey struct{}
func WithOwnerID(ctx context.Context,id string)context.Context{return context.WithValue(ctx,ownerContextKey{},id)}
func ownerIDFromContext(ctx context.Context)string{v,_:=ctx.Value(ownerContextKey{}).(string);return v}

func RegisterCoreCommands(r *Registry)error{
	commands:=[]Command{
		{Name:"ping",Aliases:[]string{"latency"},Description:"Check bot responsiveness.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			start:=time.Now();msg,err:=s.ChannelMessageSend(m.ChannelID,"Pong!");if err!=nil{return err}
			_,err=s.ChannelMessageEdit(m.ChannelID,msg.ID,fmt.Sprintf("Pong! Gateway heartbeat: %s · Response: %s",s.HeartbeatLatency().Round(time.Millisecond),time.Since(start).Round(time.Millisecond)));return err
		}},
		{Name:"help",Description:"Show available commands.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			_,err:=s.ChannelMessageSend(m.ChannelID,"The full permission-filtered command catalogue is being ported. Use the dashboard Commands page when it is available.");return err
		}},
		{Name:"botinfo",Aliases:[]string{"about"},Description:"Show bot runtime information.",Category:"Information",Handler:func(ctx context.Context,s *discordgo.Session,m *discordgo.MessageCreate,_ []string)error{
			embed:=&discordgo.MessageEmbed{Title:"Programming Bot",Description:"Private, centrally managed Go edition.",Color:0x5865F2,Fields:[]*discordgo.MessageEmbedField{{Name:"Guilds",Value:fmt.Sprint(len(s.State.Guilds)),Inline:true},{Name:"Management",Value:"Central owner-controlled",Inline:true}}}
			_,err:=s.ChannelMessageSendEmbed(m.ChannelID,embed);return err
		}},
	}
	for _,cmd:=range commands{if err:=r.Register(cmd);err!=nil{return err}}
	return nil
}
func NewSession(token string)(*discordgo.Session,error){
	s,err:=discordgo.New("Bot "+token);if err!=nil{return nil,err}
	s.Identify.Intents=discordgo.IntentsGuilds|discordgo.IntentsGuildMessages|discordgo.IntentsMessageContent|discordgo.IntentsGuildMembers|discordgo.IntentsGuildModeration
	return s,nil
}
