import type Database from "better-sqlite3";

export function verifyDatabaseReadiness(database: Pick<Database.Database, "prepare">): void {
  database.prepare("SELECT 1").get();
}
