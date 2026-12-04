import { db } from "./connection";
db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
const migrations=[
 {version:1,file:"./migrations/001_core.sql"},
 {version:2,file:"./migrations/002_translation_usage.sql"},
 {version:3,file:"./migrations/003_feature_state.sql"},
 {version:4,file:"./migrations/004_modmail_workflows.sql"},
 {version:5,file:"./migrations/005_modmail_open_ticket_guard.sql"},
 {version:6,file:"./migrations/006_modmail_inactivity.sql"},
 {version:7,file:"./migrations/007_modmail_snippets.sql"},
 {version:8,file:"./migrations/008_modmail_feedback.sql"},
 {version:9,file:"./migrations/009_modmail_retention.sql"},
 {version:10,file:"./migrations/010_game_sessions.sql"},
];
for(const migration of migrations){
 const applied=db.query("SELECT version FROM schema_migrations WHERE version=?").get(migration.version);
 if(applied)continue;
 const sql=await Bun.file(new URL(migration.file,import.meta.url)).text();
 db.transaction(()=>{db.exec(sql);db.query("INSERT INTO schema_migrations(version) VALUES (?)").run(migration.version);})();
}
