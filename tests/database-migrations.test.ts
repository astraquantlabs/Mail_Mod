import { Database } from "bun:sqlite";
import { describe,expect,test } from "bun:test";
const migrationPaths=[
 "../src/database/migrations/001_core.sql",
 "../src/database/migrations/002_translation_usage.sql",
 "../src/database/migrations/003_feature_state.sql",
 "../src/database/migrations/004_modmail_workflows.sql",
];
describe("SQLite migrations",()=>{
 test("all numbered migrations apply cleanly to a fresh database",async()=>{
  const db=new Database(":memory:",{strict:true});
  try{
   for(const path of migrationPaths)db.exec(await Bun.file(new URL(path,import.meta.url)).text());
   const tables=db.query<{name:string},[]>("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
   expect(tables).toContain("guild_settings");expect(tables).toContain("modmail_blocks");expect(tables).toContain("translation_user_usage");
   const snowballColumns=db.query<{name:string},[]>("PRAGMA table_info(snowball_stats)").all().map(row=>row.name);
   expect(snowballColumns).toContain("last_collect_at");expect(snowballColumns).toContain("opted_out");
   const ticketColumns=db.query<{name:string},[]>("PRAGMA table_info(modmail_tickets)").all().map(row=>row.name);
   expect(ticketColumns).toContain("priority");
  }finally{db.close();}
 });
});
