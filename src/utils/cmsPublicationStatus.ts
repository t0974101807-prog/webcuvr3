export type CmsPublicationStatus = "published" | "draft" | "pending" | "unknown";

type CmsContentRow = Record<string, unknown>;

function isEnabled(value: unknown): boolean | null {
  if (value === true || value === 1 || value === "1" || value === "true") return true;
  if (value === false || value === 0 || value === "0" || value === "false") return false;
  return null;
}

export function getCmsPublicationStatus(
  row: CmsContentRow,
  publiclyVisibleByDefault = false,
): CmsPublicationStatus {
  const rawStatus = [row.status, row.publish_status, row.state]
    .find(value => typeof value === "string" && value.trim().length > 0);

  if (typeof rawStatus === "string") {
    const status = rawStatus.trim().toLocaleLowerCase("vi");
    if (status.includes("unpublished") || status.includes("chưa xuất bản")) return "pending";
    if (status.includes("publish") || status.includes("xuất bản")) return "published";
    if (status.includes("draft") || status.includes("nháp")) return "draft";
    if (status.includes("pending") || status.includes("review") || status.includes("chờ") || status.includes("duyệt")) return "pending";
    return "unknown";
  }

  if (row.is_approved !== undefined && row.is_approved !== null) {
    const approved = isEnabled(row.is_approved);
    return approved === true ? "published" : approved === false ? "pending" : "unknown";
  }

  for (const key of ["is_published", "published"]) {
    if (row[key] === undefined || row[key] === null) continue;
    const published = isEnabled(row[key]);
    return published === true ? "published" : published === false ? "draft" : "unknown";
  }

  return publiclyVisibleByDefault ? "published" : "unknown";
}
