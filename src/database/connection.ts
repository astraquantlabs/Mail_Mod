import { Database } from "bun:sqlite";
import { dirname } from "node:path";
import { mkdirSync } from "node:fs";
import { env } from "../config/runtime";
mkdirSync(dirname(env.DATABASE_PATH), { recursive: true });
export const db = new Database(env.DATABASE_PATH, { create: true, strict: true });
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA busy_timeout = 5000;");
