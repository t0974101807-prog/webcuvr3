export function filterDashboardStatsRecords<T extends object>(records: readonly T[]): T[] {
  return records.filter((record) =>
    !(
      "excludeFromDashboardStats" in record &&
      (record.excludeFromDashboardStats === true || record.excludeFromDashboardStats === 1)
    )
  );
}

export function deduplicateDashboardStatsRecords<T extends object>(records: readonly T[]): T[] {
  const uniqueRecords = new Map<string, T>();

  records.forEach((record, index) => {
    const fields = record as Record<string, unknown>;
    const identity = [fields.systemId, fields.system_id, fields.masterId, fields.master_id, fields.id]
      .find((value) => value !== undefined && value !== null && String(value).trim() !== "");
    const key = identity === undefined ? `unkeyed:${index}` : `identity:${String(identity).trim()}`;

    if (!uniqueRecords.has(key)) uniqueRecords.set(key, record);
  });

  return Array.from(uniqueRecords.values());
}
