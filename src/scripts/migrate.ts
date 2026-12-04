import { db } from "../database/connection";
import { migrateDatabase } from "../database/migrate";

try {
  await migrateDatabase(db);
  console.log("Database migrations are current.");
} finally {
  db.close();
}
