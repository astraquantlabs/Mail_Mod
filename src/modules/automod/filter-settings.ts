export type AutomodFilterId = "anti_spam" | "anti_caps" | "anti_link" | "anti_invites" | "anti_mass_mention" | "anti_emoji_spam" | "anti_nsfw_link" | "anti_attachment_spam" | "anti_zalgo_spam" | "similar_message_spam" | "character_limit_spam" | "new_line_spam" | "blacklist_word" | "image_moderation";
export type AutomodPunishmentMode = "mute" | "kick" | "ban" | "auto_mute";
export interface AutomodFilterSetting { enabled: boolean; heat: number; punishment: AutomodPunishmentMode; premiumOnly?: boolean; }
export type AutomodFilterSettings = Record<AutomodFilterId, AutomodFilterSetting>;
export const DEFAULT_AUTOMOD_FILTERS: Readonly<AutomodFilterSettings> = Object.freeze({
 anti_spam:{enabled:false,heat:15,punishment:"auto_mute"}, anti_caps:{enabled:false,heat:0.12,punishment:"auto_mute"},
 anti_link:{enabled:false,heat:100,punishment:"auto_mute"}, anti_invites:{enabled:false,heat:100,punishment:"auto_mute"},
 anti_mass_mention:{enabled:false,heat:20,punishment:"auto_mute"}, anti_emoji_spam:{enabled:false,heat:12,punishment:"auto_mute"},
 anti_nsfw_link:{enabled:false,heat:100,punishment:"auto_mute"}, anti_attachment_spam:{enabled:false,heat:20,punishment:"auto_mute"},
 anti_zalgo_spam:{enabled:false,heat:1.5,punishment:"auto_mute"}, similar_message_spam:{enabled:false,heat:22,punishment:"auto_mute"},
 character_limit_spam:{enabled:false,heat:0.08,punishment:"auto_mute"}, new_line_spam:{enabled:false,heat:5,punishment:"auto_mute"},
 blacklist_word:{enabled:false,heat:100,punishment:"auto_mute"}, image_moderation:{enabled:false,heat:100,punishment:"auto_mute",premiumOnly:true},
});
const IDS=Object.keys(DEFAULT_AUTOMOD_FILTERS) as AutomodFilterId[];
const MODES=new Set<AutomodPunishmentMode>(["mute","kick","ban","auto_mute"]);
export function readAutomodFilterSettings(value:unknown):AutomodFilterSettings {
 const raw=value&&typeof value==="object"?value as Record<string,unknown>:{};
 const result={} as AutomodFilterSettings;
 for(const id of IDS){const item=raw[id]&&typeof raw[id]==="object"?raw[id] as Record<string,unknown>:{};
  const fallback=DEFAULT_AUTOMOD_FILTERS[id],heat=item.heat,mode=item.punishment;
  result[id]={enabled:item.enabled===true,heat:typeof heat==="number"&&Number.isFinite(heat)&&heat>0&&heat<=100?heat:fallback.heat,
   punishment:typeof mode==="string"&&MODES.has(mode as AutomodPunishmentMode)?mode as AutomodPunishmentMode:fallback.punishment,
   ...(id==="image_moderation"?{premiumOnly:true}:{})};
 }
 return result;
}
export function updateAutomodFilter(current:unknown,id:AutomodFilterId,update:Partial<Pick<AutomodFilterSetting,"enabled"|"heat"|"punishment">>):AutomodFilterSettings {
 const result=readAutomodFilterSettings(current),previous=result[id],heat=update.heat??previous.heat;
 if(!Number.isFinite(heat)||heat<=0||heat>100)throw new RangeError("Filter heat must be greater than 0 and at most 100.");
 result[id]={...previous,enabled:update.enabled??previous.enabled,heat,punishment:update.punishment??previous.punishment};return result;
}