import { db } from "../connection";

const GLOBAL_DAILY_LIMIT = 4_500;
const USER_DAILY_LIMIT = 800;

export function reserveTranslationUsage(userId: string, characters: number, now = new Date()): boolean {
  if (!Number.isInteger(characters) || characters < 1 || characters > 800) return false;
  const day = now.toISOString().slice(0, 10);
  return db.transaction(() => {
    db.query("INSERT INTO translation_global_usage(day, chars) VALUES (?, 0) ON CONFLICT(day) DO NOTHING").run(day);
    db.query("INSERT INTO translation_user_usage(day, user_id, chars) VALUES (?, ?, 0) ON CONFLICT(day, user_id) DO NOTHING").run(day, userId);
    const global = db.query<{ chars: number }, [string]>("SELECT chars FROM translation_global_usage WHERE day = ?").get(day);
    const user = db.query<{ chars: number }, [string, string]>("SELECT chars FROM translation_user_usage WHERE day = ? AND user_id = ?").get(day, userId);
    if (!global || !user || global.chars + characters > GLOBAL_DAILY_LIMIT || user.chars + characters > USER_DAILY_LIMIT) return false;
    db.query("UPDATE translation_global_usage SET chars = chars + ? WHERE day = ?").run(characters, day);
    db.query("UPDATE translation_user_usage SET chars = chars + ? WHERE day = ? AND user_id = ?").run(characters, day, userId);
    return true;
  })();
}

export function releaseTranslationUsage(userId:string,characters:number,now=new Date()):void{
 if(!Number.isInteger(characters)||characters<1||characters>800)return;
 const day=now.toISOString().slice(0,10);
 db.transaction(()=>{
  db.query("UPDATE translation_global_usage SET chars=MAX(0,chars-?) WHERE day=?").run(characters,day);
  db.query("UPDATE translation_user_usage SET chars=MAX(0,chars-?) WHERE day=? AND user_id=?").run(characters,day,userId);
 })();
}
