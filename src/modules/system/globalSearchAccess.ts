import db from "../../db/database";
import { checkResourceAccess } from "../../middleware/auth";

export type LegacyCaseSearchResult = {
  id: string;
  name: string;
  client: string;
  fee: number;
};

export type LegacyFileSearchResult = {
  id: string;
  case_id: string;
  filename: string;
};

export function filterGlobalSearchRecords<T extends { id?: unknown }>(
  records: T[],
  user: unknown,
  isClient: boolean,
): T[] {
  if (!isClient) return records;
  return records.filter(record =>
    checkResourceAccess(user, "record", String(record.id || "")),
  );
}

export function searchLegacyCases(searchLike: string, clientId?: string) {
  if (clientId !== undefined) {
    return db.prepare(`
      SELECT id, name, client, fee
      FROM cases
      WHERE client = ? AND (id LIKE ? OR name LIKE ? OR client LIKE ?)
    `).all(clientId, searchLike, searchLike, searchLike) as LegacyCaseSearchResult[];
  }

  return db.prepare(`
    SELECT id, name, client, fee
    FROM cases
    WHERE id LIKE ? OR name LIKE ? OR client LIKE ?
  `).all(searchLike, searchLike, searchLike) as LegacyCaseSearchResult[];
}

export function searchLegacyFiles(searchLike: string, clientId?: string) {
  if (clientId !== undefined) {
    return db.prepare(`
      SELECT files.id, files.case_id, files.filename
      FROM files
      INNER JOIN cases ON cases.id = files.case_id
      WHERE cases.client = ? AND files.filename LIKE ?
      LIMIT 20
    `).all(clientId, searchLike) as LegacyFileSearchResult[];
  }

  return db.prepare(`
    SELECT id, case_id, filename
    FROM files
    WHERE filename LIKE ?
    LIMIT 20
  `).all(searchLike) as LegacyFileSearchResult[];
}
