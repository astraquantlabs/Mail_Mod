package discord

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

type Command struct {
	Name               string
	Aliases            []string
	Description        string
	Usage              string
	Category           string
	OwnerOnly          bool
	StaffOnly          bool
	RequiredPermission int64
	Handler            func(context.Context, *discordgo.Session, *discordgo.MessageCreate, []string) error
}
type Registry struct {
	prefix   string
	commands map[string]Command
}

func NewRegistry(prefix string) *Registry {
	if prefix == "" {
		prefix = "!"
	}
	return &Registry{prefix: prefix, commands: make(map[string]Command)}
}
func (r *Registry) Register(command Command) error {
	name := strings.ToLower(strings.TrimSpace(command.Name))
	if name == "" || command.Handler == nil {
		return fmt.Errorf("command name and handler are required")
	}
	if _, ok := r.commands[name]; ok {
		return fmt.Errorf("command %q already registered", name)
	}

	// Validate the complete command namespace before mutating the registry.
	// This prevents aliases from shadowing this command, one another, or an
	// existing command, and guarantees failed registration is atomic.
	seen := map[string]struct{}{name: {}}
	aliases := make([]string, 0, len(command.Aliases))
	for _, rawAlias := range command.Aliases {
		alias := strings.ToLower(strings.TrimSpace(rawAlias))
		if alias == "" {
			continue
		}
		if _, duplicate := seen[alias]; duplicate {
			return fmt.Errorf("command alias %q conflicts with another command name or alias", alias)
		}
		if _, exists := r.commands[alias]; exists {
			return fmt.Errorf("command alias %q already registered", alias)
		}
		seen[alias] = struct{}{}
		aliases = append(aliases, alias)
	}

	command.Name = name
	command.Aliases = aliases
	r.commands[name] = command
	for _, alias := range aliases {
		r.commands[alias] = command
	}
	return nil
}
func (r *Registry) HandleMessage(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate) error {
	if m == nil || m.Author == nil || m.Author.Bot || m.GuildID == "" {
		return nil
	}
	content := strings.TrimSpace(m.Content)
	if !strings.HasPrefix(content, r.prefix) {
		return nil
	}
	fields := strings.Fields(strings.TrimPrefix(content, r.prefix))
	if len(fields) == 0 {
		return nil
	}
	command, ok := r.commands[strings.ToLower(fields[0])]
	if !ok {
		return nil
	}
	if command.OwnerOnly && m.Author.ID != ownerIDFromContext(ctx) {
		_, _ = s.ChannelMessageSend(m.ChannelID, "This command is restricted to the bot owner.")
		return nil
	}
	if command.StaffOnly || command.RequiredPermission != 0 {
		permissions, err := s.State.UserChannelPermissions(m.Author.ID, m.ChannelID)
		required := command.RequiredPermission
		if required == 0 {
			required = discordgo.PermissionManageGuild
		}
		if err != nil || int64(permissions)&required != required {
			_, _ = s.ChannelMessageSend(m.ChannelID, "You do not have the required Discord permissions for this command.")
			return nil
		}
	}
	handlerCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	return command.Handler(handlerCtx, s, m, fields[1:])
}

type ownerContextKey struct{}

func WithOwnerID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, ownerContextKey{}, id)
}
func ownerIDFromContext(ctx context.Context) string {
	v, _ := ctx.Value(ownerContextKey{}).(string)
	return v
}

func RegisterCoreCommands(r *Registry) error {
	commands := []Command{
		{Name: "ping", Aliases: []string{"latency"}, Description: "Check bot responsiveness.", Category: "Information", Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, _ []string) error {
			start := time.Now()
			msg, err := s.ChannelMessageSend(m.ChannelID, "Pong!")
			if err != nil {
				return err
			}
			_, err = s.ChannelMessageEdit(m.ChannelID, msg.ID, fmt.Sprintf("Pong! Gateway heartbeat: %s · Response: %s", s.HeartbeatLatency().Round(time.Millisecond), time.Since(start).Round(time.Millisecond)))
			return err
		}},
		{Name: "help", Description: "Show commands available to your permissions.", Category: "Information", Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, _ []string) error {
			permissions, _ := s.State.UserChannelPermissions(m.Author.ID, m.ChannelID)
			owner := m.Author.ID == ownerIDFromContext(ctx)
			unique := make(map[string]Command)
			for _, cmd := range r.commands {
				unique[cmd.Name] = cmd
			}
			commands := make([]Command, 0, len(unique))
			for _, cmd := range unique {
				if cmd.OwnerOnly && !owner {
					continue
				}
				if (cmd.StaffOnly || cmd.RequiredPermission != 0) && !owner {
					required := cmd.RequiredPermission
					if required == 0 {
						required = discordgo.PermissionManageGuild
					}
					if int64(permissions)&required != required {
						continue
					}
				}
				commands = append(commands, cmd)
			}
			sort.Slice(commands, func(i, j int) bool {
				if commands[i].Category == commands[j].Category {
					return commands[i].Name < commands[j].Name
				}
				return commands[i].Category < commands[j].Category
			})
			groups := make(map[string][]string)
			order := []string{}
			for _, cmd := range commands {
				if _, ok := groups[cmd.Category]; !ok {
					order = append(order, cmd.Category)
				}
				line := "**" + cmd.Name + "** — " + cmd.Description
				if cmd.Usage != "" {
					line += " Usage: " + cmd.Usage
				}
				groups[cmd.Category] = append(groups[cmd.Category], line)
			}
			fields := make([]*discordgo.MessageEmbedField, 0, len(order))
			for _, category := range order {
				value := strings.Join(groups[category], " | ")
				if len(value) > 1024 {
					value = value[:1000] + " ..."
				}
				fields = append(fields, &discordgo.MessageEmbedField{Name: category, Value: value, Inline: false})
			}
			embed := &discordgo.MessageEmbed{Title: "Programming Bot commands", Description: "Prefix: " + r.prefix + " | Commands are filtered by your Discord permissions.", Color: 0x5865F2, Fields: fields}
			_, err := s.ChannelMessageSendEmbed(m.ChannelID, embed)
			return err
		}},
		{Name: "botinfo", Aliases: []string{"about"}, Description: "Show bot runtime information.", Category: "Information", Handler: func(ctx context.Context, s *discordgo.Session, m *discordgo.MessageCreate, _ []string) error {
			embed := &discordgo.MessageEmbed{Title: "Programming Bot", Description: "Private, centrally managed Go edition.", Color: 0x5865F2, Fields: []*discordgo.MessageEmbedField{{Name: "Guilds", Value: fmt.Sprint(len(s.State.Guilds)), Inline: true}, {Name: "Management", Value: "Central owner-controlled", Inline: true}}}
			_, err := s.ChannelMessageSendEmbed(m.ChannelID, embed)
			return err
		}},
	}
	for _, cmd := range commands {
		if err := r.Register(cmd); err != nil {
			return err
		}
	}
	return nil
}
func NewSession(token string) (*discordgo.Session, error) {
	s, err := discordgo.New("Bot " + token)
	if err != nil {
		return nil, err
	}
	s.Identify.Intents = discordgo.IntentsGuilds | discordgo.IntentsGuildMessages | discordgo.IntentsMessageContent | discordgo.IntentsGuildMembers | discordgo.IntentsGuildBans
	return s, nil
}
