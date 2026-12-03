import { EmbedBuilder } from "discord.js";
import { buildTranslationComponents } from "../modules/translation/components";

export function translatableEmbed(title: string, description: string) {
  const embed = new EmbedBuilder().setTitle(title).setDescription(description);
  return { embed, components: buildTranslationComponents(title + "\n" + description) };
}
