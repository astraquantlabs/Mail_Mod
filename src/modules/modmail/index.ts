import {
  ActionRowBuilder, ChannelType, Events, PermissionFlagsBits, StringSelectMenuBuilder,
  type Client, type Message, type StringSelectMenuInteraction, type GuildTextBasedChannel,
} from "discord.js";
import { getGuildSettings } from "../../database/repositories/guild-settings";
import { hasAccess } from "../../core/permission-guard";
import { logger } from "../../core/logger";
import { createTicket, findOpenTicket, findTicketByChannel, storeTicketMessage, isModmailBlocked, closeTicket, listTicketsForInactivityReview, markTicketInactivityWarned, listExpiredClosedTickets, deleteExpiredTicketRecord } from "./repository";
import { getInactivityAction } from "./inactivity-policy";
import { handleModmailFeedback, sendModmailFeedbackPrompt } from "./feedback";
import { sendModmailLog } from "./logging";
import { isBotCommandMessage } from "./message-filter";
import { validateStaffRoleSelection } from "./access-policy";

type Pending = { userId: string; guildIds: string[]; content: string; attachments: string[]; expiresAt: number };
const pending = new Map<string, Pending>();
const MAX_PENDING = 500;
const MAX_STORED_MESSAGE = 4_000;

function attachmentLinks(message: Message): string[] {
  return [...message.attachments.values()].slice(0, 5).map((file) => file.url);
}
function prunePending(): void {
  const now = Date.now();
  for (const [id, value] of pending) if (value.expiresAt <= now) pending.delete(id);
  while (pending.size >= MAX_PENDING) {
    const oldest = pending.keys().next().value as string | undefined;
    if (!oldest) break;
    pending.delete(oldest);
  }
}
async function sendChunks(channel: GuildTextBasedChannel, content: string): Promise<void> {
  const chunks = content.match(/[\s\S]{1,1800}/gu) ?? [];
  for (const chunk of chunks) await channel.send({ content: chunk, allowedMentions: { parse: [] } });
}
async function sendTicketMessage(
  channel: GuildTextBasedChannel,
  header: string,
  content: string,
  attachments: string[],
): Promise<void> {
  await channel.send({ content: header.slice(0, 1900), allowedMentions: { parse: [] } });
  if (content) await sendChunks(channel, content);
  for (const attachment of attachments) await channel.send({ content: attachment.slice(0, 1900), allowedMentions: { parse: [] } });
}
async function sendUserMessage(client: Client, userId: string, header: string, content: string): Promise<void> {
  const user = await client.users.fetch(userId);
  await user.send({ content: header.slice(0, 1900), allowedMentions: { parse: [] } });
  const chunks = content.match(/[\s\S]{1,1800}/gu) ?? [];
  for (const chunk of chunks) await user.send({ content: chunk, allowedMentions: { parse: [] } });
}
async function openTicketForGuild(
  client: Client, message: Message, guildId: string, content: string, attachments: string[],
): Promise<void> {
  const guild = await client.guilds.fetch(guildId).catch(() => null);
  if (!guild) { await message.reply("That server is no longer available."); return; }
  if (isModmailBlocked(guild.id, message.author.id)) { await message.reply("You cannot open a modmail ticket in this server."); return; }

  const settings = getGuildSettings(guild.id);
  if (!settings.modmailCategoryId) { await message.reply("Modmail is not configured for that server."); return; }
  const category = await guild.channels.fetch(settings.modmailCategoryId).catch(() => null);
  if (!category || category.type !== ChannelType.GuildCategory) {
    await message.reply("The configured modmail category is unavailable. Contact server staff."); return;
  }
  let staffRoleId: string | null = null;
  if (!settings.staffRoleId) { await message.reply("Modmail is not ready. An administrator must configure a staff role with !setup staff-role first."); return; }
  if (settings.staffRoleId) {
    const staffRole = await guild.roles.fetch(settings.staffRoleId).catch(() => null);
    if (!staffRole) { await message.reply("The configured staff role no longer exists. Ask an administrator to update modmail settings."); return; }
    const roleIssue = validateStaffRoleSelection({ id: staffRole.id, managed: staffRole.managed }, guild.roles.everyone.id);
    if (roleIssue) { await message.reply("Modmail is disabled for this server until an administrator selects a valid, non-public staff role."); return; }
    staffRoleId = staffRole.id;
  }

  const existing = findOpenTicket(guild.id, message.author.id);
  if (existing?.channel_id) {
    const existingChannel = await guild.channels.fetch(existing.channel_id).catch(() => null);
    if (existingChannel?.isTextBased() && "send" in existingChannel) {
      await sendTicketMessage(existingChannel as GuildTextBasedChannel, "New message from " + message.author.tag + ":", content || "[attachment]", attachments);
      storeTicketMessage(existing.id, message.author.id, "inbound", [content, ...attachments].join("\n").slice(0, MAX_STORED_MESSAGE));
      await message.reply("Your message has been added to ticket #" + existing.id + ".");
      return;
    }
    closeTicket(existing.id);
  }

  const me = await guild.members.fetchMe();
  if (!me.permissions.has(PermissionFlagsBits.ManageChannels) ||
      !me.permissions.has(PermissionFlagsBits.ViewChannel) ||
      !me.permissions.has(PermissionFlagsBits.SendMessages)) {
    await message.reply("Modmail is temporarily unavailable. The bot needs Manage Channels, View Channel, and Send Messages.");
    return;
  }

  const channel = await guild.channels.create({
    name: "modmail-" + message.author.username.toLowerCase().replace(/[^a-z0-9-]/gu, "").slice(0, 25) + "-" + Date.now().toString().slice(-5),
    type: ChannelType.GuildText,
    parent: category.id,
    topic: "Modmail user " + message.author.id,
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: me.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ...(staffRoleId ? [{ id: staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }] : []),
      ...guild.roles.cache
        .filter((role) => role.id !== guild.roles.everyone.id && role.id !== staffRoleId &&
          (role.permissions.has(PermissionFlagsBits.Administrator) || role.permissions.has(PermissionFlagsBits.ManageGuild)))
        .map((role) => ({ id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] })),
    ],
  }).catch((error: unknown) => {
    logger.error({ err: error, guildId, userId: message.author.id }, "Could not create modmail channel");
    return null;
  });
  if (!channel) { await message.reply("Could not create your ticket. Please contact server staff."); return; }

  let ticketId: number;
  try {
    ticketId = createTicket(guild.id, message.author.id, channel.id);
    await sendTicketMessage(channel, "Modmail ticket opened for " + message.author.tag + " (" + message.author.id + ").", content || "[attachment]", attachments);
    storeTicketMessage(ticketId, message.author.id, "inbound", [content, ...attachments].join("\n").slice(0, MAX_STORED_MESSAGE));
  } catch (error) {
    logger.error({ err: error, guildId, channelId: channel.id }, "Modmail ticket initialization failed");
    if (typeof ticketId! === "number") closeTicket(ticketId!);
    await channel.delete("Rollback incomplete modmail ticket").catch(() => undefined);
    await message.reply("Ticket setup failed safely. Please send your message again or contact staff.");
    return;
  }

  await sendModmailLog(client, guild.id, "Modmail ticket #" + ticketId + " opened for user " + message.author.id + " in <#" + channel.id + ">.");
  await message.reply("Your modmail ticket #" + ticketId + " has been opened. Staff will reply here.");
}

async function handleMessage(client: Client, message: Message): Promise<void> {
  if (message.author.bot) return;
  if (!message.guild) {
    const available = client.guilds.cache.filter((guild) =>
      Boolean(getGuildSettings(guild.id).modmailCategoryId) && !isModmailBlocked(guild.id, message.author.id),
    );
    if (available.size === 0) {
      await message.reply("Modmail is not configured or available to you in any server.");
      return;
    }
    const content = message.content;
    const attachments = attachmentLinks(message);
    if (!content.trim() && attachments.length === 0) {
      await message.reply("Send a message or attach a file to open a ticket.");
      return;
    }
    if (available.size === 1) {
      await openTicketForGuild(client, message, available.first()!.id, content, attachments);
      return;
    }
    prunePending();
    const token = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
    const guildIds = available.map((guild) => guild.id).slice(0, 25);
    pending.set(token, { userId: message.author.id, guildIds, content, attachments, expiresAt: Date.now() + 10 * 60_000 });
    const menu = new StringSelectMenuBuilder().setCustomId("modmail:server:" + token)
      .setPlaceholder("Choose the server to contact")
      .addOptions(available.map((guild) => ({
        label: guild.name.slice(0, 100), value: guild.id, description: "Open a private support ticket",
      })).slice(0, 25));
    await message.reply({ content: "Which server do you want to contact?", components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] });
    return;
  }

  const settings = getGuildSettings(message.guild.id);
  if (client.user && isBotCommandMessage(message.content, settings.prefix, client.user.id)) return;
  const ticket = findTicketByChannel(message.channelId);
  if (!ticket || ticket.status !== "open" || ticket.guild_id !== message.guild.id) return;
  const member = message.member;
  if (!member || !hasAccess("staff", member)) return;
  const content = message.content || "[attachment]";
  const attachments = attachmentLinks(message);
  try {
    await sendUserMessage(client, ticket.user_id, "**Staff reply — Ticket #" + ticket.id + "**", [content, ...attachments].join("\n"));
    storeTicketMessage(ticket.id, message.author.id, "outbound", [content, ...attachments].join("\n").slice(0, MAX_STORED_MESSAGE));
    await message.react("📨").catch(() => undefined);
  } catch {
    await message.reply("Could not DM the user. They may have DMs disabled.");
  }
}

async function handleSelector(client: Client, interaction: StringSelectMenuInteraction): Promise<void> {
  if (!interaction.customId.startsWith("modmail:server:")) return;
  const token = interaction.customId.split(":")[2] ?? "";
  const request = pending.get(token);
  if (!request || request.expiresAt <= Date.now() || request.userId !== interaction.user.id) {
    pending.delete(token);
    await interaction.reply({ content: "This server selector expired or belongs to another user.", ephemeral: true });
    return;
  }
  const guildId = interaction.values[0];
  if (!guildId || !request.guildIds.includes(guildId)) {
    await interaction.reply({ content: "That server was not part of this request.", ephemeral: true });
    return;
  }
  pending.delete(token);
  await interaction.deferUpdate();
  const dm = interaction.channel;
  if (!dm?.isDMBased()) {
    await interaction.followUp({ content: "Please continue in DMs with the bot.", ephemeral: true });
    return;
  }
  const userMessage = await dm.messages.fetch(interaction.message.id).catch(() => null);
  if (!userMessage) {
    await interaction.followUp({ content: "Could not retrieve your request. Send your message again.", ephemeral: true });
    return;
  }
  await openTicketForGuild(client, userMessage, guildId, request.content, request.attachments);
  await interaction.message.edit({ components: [] }).catch(() => undefined);
}

async function runInactivitySweep(client: Client): Promise<void> {
  for (const ticket of listTicketsForInactivityReview()) {
    const lastActivity = Date.parse(ticket.last_activity_at.replace(" ", "T") + "Z");
    const action = getInactivityAction(lastActivity, Date.now());
    if (action === "warn" && !ticket.inactivity_warned_at) {
      const user = await client.users.fetch(ticket.user_id).catch(() => null);
      if (user) await user.send("Your modmail ticket #" + ticket.id + " has been inactive for three days. Reply to keep it open.").catch(() => undefined);
      markTicketInactivityWarned(ticket.id);
      await sendModmailLog(client, ticket.guild_id, "Inactivity warning sent for modmail ticket #" + ticket.id + ".");
    } else if (action === "close") {
      closeTicket(ticket.id);
      await sendModmailFeedbackPrompt(client,ticket.id,ticket.user_id,"Your modmail ticket #"+ticket.id+" was closed after four days without activity. You can open a new ticket at any time.");
      await sendModmailLog(client, ticket.guild_id, "Modmail ticket #" + ticket.id + " auto-closed after four days without activity.");
    }
  }
}

async function pruneExpiredModmailTickets(client: Client): Promise<void> {
  for (const ticket of listExpiredClosedTickets()) {
    const channel = await client.channels.fetch(ticket.channel_id).catch(() => null);
    if (channel) {
      if (channel.type !== ChannelType.GuildText || channel.guildId !== ticket.guild_id) {
        logger.warn({ ticketId: ticket.id, channelId: ticket.channel_id }, "Skipped modmail retention cleanup for an unexpected channel");
        continue;
      }
      try { await channel.delete("Modmail retention policy: " + ticket.retention_days + " days"); }
      catch (error) {
        logger.warn({ err: error, ticketId: ticket.id }, "Could not delete expired modmail channel; transcript retained");
        continue;
      }
    }
    if (deleteExpiredTicketRecord(ticket.id)) {
      await sendModmailLog(client, ticket.guild_id, "Closed modmail ticket #" + ticket.id + " and its transcript were removed after " + ticket.retention_days + " days.");
    }
  }
}

export function registerModmail(client: Client): void {
  client.on(Events.InteractionCreate, (interaction) => {
    if (!interaction.isButton() || !interaction.customId.startsWith("modmail:feedback:")) return;
    void handleModmailFeedback(interaction).catch((error: unknown) => logger.error({ err: error }, "Modmail feedback interaction failed"));
  });
  client.once(Events.ClientReady, () => {
    void runInactivitySweep(client).catch((error: unknown) => logger.error({ err: error }, "Initial modmail inactivity sweep failed"));
    void pruneExpiredModmailTickets(client).catch((error: unknown) => logger.error({ err: error }, "Initial modmail retention cleanup failed"));
    const timer = setInterval(() => {
      void runInactivitySweep(client).catch((error: unknown) => logger.error({ err: error }, "Modmail inactivity sweep failed"));
      void pruneExpiredModmailTickets(client).catch((error: unknown) => logger.error({ err: error }, "Modmail retention cleanup failed"));
    }, 60 * 60_000);
    timer.unref();
  });
  client.on(Events.MessageCreate, (message) => {
    void handleMessage(client, message).catch((error: unknown) =>
      logger.error({ err: error, userId: message.author.id }, "Modmail message handler failed"),
    );
  });
  client.on(Events.InteractionCreate, (interaction) => {
    if (!interaction.isStringSelectMenu()) return;
    void handleSelector(client, interaction).catch((error: unknown) =>
      logger.error({ err: error, userId: interaction.user.id }, "Modmail selector handler failed"),
    );
  });
}
