import { randomUUID } from "node:crypto";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  type MessageCreateOptions,
} from "discord.js";
import { LANGUAGES } from "./languages";

type StoredText = { text: string; expiresAt: number };
const sources = new Map<string, StoredText>();
const SOURCE_LIMIT = 1_000;
const SOURCE_TTL = 10 * 60 * 1000;

function pruneSources(now = Date.now()): void {
  for (const [id, entry] of sources) if (entry.expiresAt <= now) sources.delete(id);
  while (sources.size >= SOURCE_LIMIT) {
    const oldest = sources.keys().next().value as string | undefined;
    if (!oldest) break;
    sources.delete(oldest);
  }
}

export function getTranslationSource(id: string): string | undefined {
  const entry = sources.get(id);
  if (!entry || entry.expiresAt <= Date.now()) {
    sources.delete(id);
    return undefined;
  }
  return entry.text;
}

export function buildTranslationComponents(text: string): NonNullable<MessageCreateOptions["components"]> {
  const id = randomUUID().replaceAll("-", "").slice(0, 16);
  pruneSources();
  sources.set(id, { text: text.slice(0, 800), expiresAt: Date.now() + SOURCE_TTL });
  const select = new StringSelectMenuBuilder()
    .setCustomId("tr:language:" + id)
    .setPlaceholder("Choose your preferred language")
    .addOptions(LANGUAGES.map((language) => ({ label: language.label, value: language.code })));
  const button = new ButtonBuilder()
    .setCustomId("tr:preferred:" + id)
    .setLabel("Translate")
    .setStyle(ButtonStyle.Primary);
  return [
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select).toJSON(),
    new ActionRowBuilder<ButtonBuilder>().addComponents(button).toJSON(),
  ];
}
