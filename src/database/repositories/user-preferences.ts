import { db } from "../connection";
export type LanguageCode = "en" | "es" | "pt" | "hi" | "ru";
const allowed = new Set<LanguageCode>(["en", "es", "pt", "hi", "ru"]);
export function getLanguage(userId: string): LanguageCode {
  const row = db.query<{ language: string }, [string]>("SELECT language FROM user_preferences WHERE user_id = ?").get(userId);
  return row && allowed.has(row.language as LanguageCode) ? row.language as LanguageCode : "en";
}
export function setLanguage(userId: string, language: LanguageCode): void {
  if (!allowed.has(language)) throw new Error("Unsupported language");
  db.query("INSERT INTO user_preferences(user_id,language) VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET language=excluded.language,updated_at=CURRENT_TIMESTAMP").run(userId, language);
}
