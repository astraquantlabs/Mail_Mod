import "../database/migrate";
import { db } from "../database/connection";
db.close();
console.log("Database migrations are current.");
