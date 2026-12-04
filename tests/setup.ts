process.env.DISCORD_TOKEN ??= "test-token";
process.env.DISCORD_APPLICATION_ID ??= "12345678901234567";
process.env.DATABASE_PATH = ":memory:";

const { db } = await import("../src/database/connection");
const { migrateDatabase } = await import("../src/database/migrate");

await migrateDatabase(db);

export {};
