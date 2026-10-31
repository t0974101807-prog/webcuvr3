import type Database from "better-sqlite3";

export type SqliteRecordIdentities = Readonly<Record<string, readonly string[]>>;

function quoteIdentifier(identifier: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new Error(`Invalid SQLite identifier in sync identity configuration: ${identifier}`);
  }
  return `"${identifier}"`;
}

export function ensureUniqueRecordIdentities(
  database: Pick<Database.Database, "prepare" | "exec" | "transaction">,
  recordIdentities: SqliteRecordIdentities
): void {
  const migrate = database.transaction(() => {
    for (const [tableName, identityColumns] of Object.entries(recordIdentities)) {
      if (identityColumns.length === 0) {
        throw new Error(`No identity columns configured for SQLite table "${tableName}".`);
      }

      const table = quoteIdentifier(tableName);
      const tableExists = database.prepare(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?"
      ).get(tableName);
      if (!tableExists) continue;

      const existingColumns = new Set(
        (database.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>)
          .map(column => column.name)
      );
      const missingColumns = identityColumns.filter(column => !existingColumns.has(column));
      if (missingColumns.length > 0) {
        throw new Error(
          `SQLite table "${tableName}" is missing sync identity column(s): ${missingColumns.join(", ")}.`
        );
      }

      const columns = identityColumns.map(quoteIdentifier);
      const missingIdentity = identityColumns.map(column => {
        const quotedColumn = quoteIdentifier(column);
        return `${quotedColumn} IS NULL OR CAST(${quotedColumn} AS TEXT) = ''`;
      }).join(" OR ");
      if (database.prepare(`SELECT 1 FROM ${table} WHERE ${missingIdentity} LIMIT 1`).get()) {
        throw new Error(`SQLite table "${tableName}" contains rows with an empty sync identity.`);
      }

      if (database.prepare(
        `SELECT 1 FROM ${table} GROUP BY ${columns.join(", ")} HAVING COUNT(*) > 1 LIMIT 1`
      ).get()) {
        throw new Error(
          `SQLite table "${tableName}" contains duplicate sync identities (${identityColumns.join(", ")}).`
        );
      }

      const indexName = quoteIdentifier(`idx_multisite_identity_${tableName}`);
      database.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ${indexName} ON ${table} (${columns.join(", ")})`);
    }
  });

  migrate();
}
