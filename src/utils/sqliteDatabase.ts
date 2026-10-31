import Database from "better-sqlite3";

export function openSqliteDatabase(
  databasePath: string,
  pragmas: readonly string[] = []
): Database.Database {
  const database = new Database(databasePath);
  try {
    for (const pragma of pragmas) database.pragma(pragma);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
