import {
  ChannelType,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  TextDisplayBuilder,
} from "discord.js";
import type { BotCommand } from "../core/command-types";
import { errorEmbed, successEmbed } from "../embeds";
import {
  decodeEscapedNewlines,
  parseAccentColor,
  splitAnnouncementBody,
  splitAnnouncementSections,
  validateBannerUrl,
} from "./announce-format";

type ParsedAnnouncement = { channelId: string; title: string; body: string };

const CHANNEL_ID = /^(?:<#(\d{17,20})>|(\d{17,20}))$/u;

export function parsePrefixAnnouncement(rawArgs: string, fallbackChannelId: string): ParsedAnnouncement | null {
  const raw = decodeEscapedNewlines(rawArgs).trim();
  if (!raw) return null;

  const pipeParts = raw.split("|");
  if (pipeParts.length >= 3) {
    const first = pipeParts[0]?.trim() ?? "";
    const channelMatch = first.match(CHANNEL_ID);
    if (channelMatch) {
      const title = pipeParts[1]?.trim() ?? "";
      const body = pipeParts.slice(2).join("|").trim();
      if (!title || !body) return null;
      return { channelId: channelMatch[1] ?? channelMatch[2] ?? fallbackChannelId, title, body };
    }
  }

  let channelId = fallbackChannelId;
  let remaining = raw;
  const firstToken = raw.match(/^(\S+)(?:\s+([\s\S]*))?$/u);
  if (firstToken?.[1]) {
    const channelMatch = firstToken[1].match(CHANNEL_ID);
    if (channelMatch) {
      channelId = channelMatch[1] ?? channelMatch[2] ?? fallbackChannelId;
      remaining = firstToken[2] ?? "";
    } else if (firstToken[1].startsWith("<#") || /^\d{17,20}$/u.test(firstToken[1])) {
      return null;
    }
  }

  const firstLineEnd = remaining.indexOf("\n");
  if (firstLineEnd < 0) return null;
  const title = remaining.slice(0, firstLineEnd).trim();
  const body = remaining.slice(firstLineEnd + 1).trim();
  if (!title || !body || title.length > 256) return null;
  return { channelId, title, body };
}

export function parseAnnouncementPing(value: string | undefined): { content: string; allowedMentions: { parse: ("everyone")[]; roles: string[] } } | null {
  const ping = (value ?? "none").trim().toLowerCase();
  if (ping === "none" || !ping) return { content: "", allowedMentions: { parse: [], roles: [] } };
  if (ping === "everyone" || ping === "@everyone") return { content: "@everyone", allowedMentions: { parse: ["everyone"], roles: [] } };
  if (ping === "here" || ping === "@here") return { content: "@here", allowedMentions: { parse: ["everyone"], roles: [] } };
  const roleId = ping.match(/^(?:<@&(\d{17,20})>|(\d{17,20}))$/u);
  if (!roleId) return null;
  const id = roleId[1] ?? roleId[2];
  if (!id) return null;
  return { content: "<@&" + id + ">", allowedMentions: { parse: [], roles: [id] } };
}

const slash = new SlashCommandBuilder()
  .setName("announce")
  .setDescription("Publish a formatted Components V2 announcement.")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addChannelOption(option => option.setName("channel").setDescription("Destination (defaults to this channel)")
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(false))
  .addStringOption(option => option.setName("title").setDescription("Card title (optional)")
    .setMaxLength(256).setRequired(false))
  .addStringOption(option => option.setName("message").setDescription("Announcement text; use \\n for line breaks")
    .setMaxLength(6000).setRequired(true))
  .addStringOption(option => option.setName("banner_url").setDescription("Optional HTTPS banner image URL").setMaxLength(500).setRequired(false))
  .addStringOption(option => option.setName("color").setDescription("Accent color in hex, e.g. #F5C542").setMaxLength(7).setRequired(false))
  .addStringOption(option => option.setName("ping").setDescription("none, everyone, here, or a role mention/ID").setMaxLength(30).setRequired(false));

type AnnouncementPart = { text: string; separatorBefore: boolean };

function makeParts(body: string): AnnouncementPart[] {
  const sections = splitAnnouncementSections(body);
  const parts: AnnouncementPart[] = [];
  sections.forEach((section, sectionIndex) => {
    const chunks = splitAnnouncementBody(section, 3_700);
    chunks.forEach((text, chunkIndex) => {
      parts.push({
        text,
        separatorBefore: sectionIndex > 0 && chunkIndex === 0,
      });
    });
  });
  return parts.length ? parts : [{ text: " ", separatorBefore: false }];
}

export const announceCommand: BotCommand = {
  name: "announce",
  description: "Publish a formatted admin-only Components V2 announcement.",
  category: "ServerAdmin",
  usage: "/announce message [channel] [title] [banner_url] [color] [ping] | !announce [#channel] Title followed by a multiline body",
  access: "admin",
  slash,
  async execute(ctx) {
    if (!ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Server only", "Announcements can only be published inside a server."));
      return;
    }

    const options = ctx.options ?? {};
    const isSlash = typeof options.message === "string";
    const parsed = isSlash
      ? {
          channelId: options.channel || ctx.channelId,
          title: options.title?.trim() || "Announcement",
          body: decodeEscapedNewlines(options.message ?? "").trim(),
        }
      : parsePrefixAnnouncement(ctx.rawArgs ?? ctx.args.join(" "), ctx.channelId);

    if (!parsed?.body || parsed.title.length > 256) {
      await ctx.replyEmbed(errorEmbed("Invalid announcement",
        "Use !announce #channel Title on the first line, then put the announcement on the following lines. For slash commands, enter message and use \\n for line breaks."));
      return;
    }

    const colorInput = isSlash ? options.color : undefined;
    const accentColor = colorInput ? parseAccentColor(colorInput) : 0x5865f2;
    if (accentColor === null) {
      await ctx.replyEmbed(errorEmbed("Invalid color", "Use a six-digit hex color such as #F5C542."));
      return;
    }
    const bannerInput = isSlash ? options.banner_url : undefined;
    const bannerUrl = validateBannerUrl(bannerInput);
    if (bannerInput && !bannerUrl) {
      await ctx.replyEmbed(errorEmbed("Invalid banner URL", "Use a valid HTTPS image URL."));
      return;
    }
    const ping = parseAnnouncementPing(isSlash ? options.ping : undefined);
    if (!ping) {
      await ctx.replyEmbed(errorEmbed("Invalid ping", "Use none, everyone, here, or a role mention/ID."));
      return;
    }

    const destination = await ctx.client.channels.fetch(parsed.channelId).catch(() => null);
    if (!destination?.isTextBased() || !("send" in destination) ||
        !("guildId" in destination) || destination.guildId !== ctx.guildId) {
      await ctx.replyEmbed(errorEmbed("Invalid channel", "Choose a text channel in this server."));
      return;
    }

    const guild = await ctx.client.guilds.fetch(ctx.guildId);
    const me = await guild.members.fetchMe();
    const permissions = destination.permissionsFor(me);
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
      await ctx.replyEmbed(errorEmbed("Missing permissions", "I need View Channel and Send Messages in the destination."));
      return;
    }

    if (ping.allowedMentions.roles.length > 0) {
      const roleId = ping.allowedMentions.roles[0];
      const role = roleId ? await guild.roles.fetch(roleId).catch(() => null) : null;
      if (!role || (!role.mentionable && !permissions.has(PermissionFlagsBits.MentionEveryone))) {
        await ctx.replyEmbed(errorEmbed("Role cannot be pinged", "The role must be mentionable, or I need Mention Everyone permission."));
        return;
      }
    }
    if (ping.allowedMentions.parse.length > 0 && !permissions.has(PermissionFlagsBits.MentionEveryone)) {
      await ctx.replyEmbed(errorEmbed("Missing permission", "I need Mention Everyone permission to send this ping."));
      return;
    }

    const parts = makeParts(parsed.body);
    const pages: AnnouncementPart[][] = [];
    let page: AnnouncementPart[] = [];
    let pageTextLength = ("# " + parsed.title).length;
    for (const part of parts) {
      if (page.length > 0 && pageTextLength + part.text.length > 4_000) {
        pages.push(page);
        page = [];
        pageTextLength = ("# " + parsed.title + " (continued)").length;
      }
      page.push(part);
      pageTextLength += part.text.length;
    }
    if (page.length) pages.push(page);

    try {
      for (const [index, pageParts] of pages.entries()) {
        const container = new ContainerBuilder().setAccentColor(accentColor);
        if (index === 0 && bannerUrl) {
          container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(
            new MediaGalleryItemBuilder().setURL(bannerUrl).setDescription(parsed.title),
          ));
        }
        if (index === 0 && ping.content) {
          container.addTextDisplayComponents(new TextDisplayBuilder().setContent(ping.content));
        }
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(
          "# " + parsed.title + (index > 0 ? " (continued)" : ""),
        ));
        for (const [partIndex, part] of pageParts.entries()) {
          if (part.separatorBefore || partIndex > 0) {
            container.addSeparatorComponents(new SeparatorBuilder()
              .setDivider(true).setSpacing(SeparatorSpacingSize.Small));
          }
          container.addTextDisplayComponents(new TextDisplayBuilder().setContent(part.text));
        }
        await destination.send({
          components: [container],
          flags: MessageFlags.IsComponentsV2,
          allowedMentions: index === 0 ? ping.allowedMentions : { parse: [] },
        });
      }
      await ctx.replyEmbed(successEmbed("Announcement published",
        "Posted " + pages.length + " formatted message" + (pages.length === 1 ? "" : "s") + " in <#" + destination.id + ">."));
    } catch {
      await ctx.replyEmbed(errorEmbed("Announcement failed",
        "Discord rejected the announcement. Check the bot's channel permissions and banner URL, then try again."));
    }
  },
};
