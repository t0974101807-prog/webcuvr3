export interface AiMutationUser {
  id?: string | number;
  username?: string;
  role?: string;
}

export interface AiMutationPermissions {
  manageLegalDocs?: boolean;
  editAllRecords?: boolean;
  editPersonalRecords?: boolean;
}

export interface AiDataPermissions extends AiMutationPermissions {
  manageFinance?: boolean;
  manageHR?: boolean;
  viewAllRecords?: boolean;
  viewEventHistory?: boolean;
  viewReports?: boolean;
}

export function canReadAiDataTool(
  toolName: string,
  targetTable: string,
  permissions: AiDataPermissions,
): boolean {
  if (toolName === "get_system_statistics") return permissions.viewReports === true;
  if (toolName === "search_call_history") {
    return permissions.viewEventHistory === true
      || permissions.viewReports === true
      || permissions.viewAllRecords === true;
  }
  if (toolName === "search_system_data" && targetTable === "invoices") {
    return permissions.manageFinance === true;
  }
  return true;
}

export function filterAiCallHistory<T extends { dossierId?: string | null }>(
  rows: T[],
  canAccessCase: (caseId: string) => boolean,
  canViewAllRecords: boolean,
): T[] {
  return rows.filter(row => {
    if (canViewAllRecords) return true;
    return Boolean(row.dossierId && canAccessCase(String(row.dossierId)));
  });
}

export function filterAiClientRows<T extends { id?: string | number; name?: string | null }>(
  rows: T[],
  canAccessClient: (client: T) => boolean,
): T[] {
  return rows.filter(canAccessClient);
}

export function canExecuteAiMutation(
  toolName: string,
  args: Record<string, unknown>,
  user: AiMutationUser | null,
  permissions: AiMutationPermissions,
  canAccessCase: (caseId: string) => boolean,
  ownsTask: (taskId: string) => boolean,
): boolean {
  if (!user) return false;
  const role = String(user.role || "");
  const isAdminOrDirector = role === "admin" || role === "director";

  if (toolName === "generate_legal_document") {
    const title = typeof args.title === "string" ? args.title.trim() : "";
    const documentType = args.documentType;
    const clientName = typeof args.clientName === "string" ? args.clientName.trim() : "";
    const content = typeof args.content === "string" ? args.content.trim() : "";
    const validDraft = title.length > 0 && title.length <= 200
      && ["Hợp đồng", "Đơn khởi kiện", "Di chúc"].includes(String(documentType))
      && clientName.length > 0 && clientName.length <= 200
      && content.length > 0 && content.length <= 50_000;
    return validDraft && (isAdminOrDirector || permissions.manageLegalDocs === true);
  }

  if (toolName !== "update_record_status") return false;

  const targetId = typeof args.targetId === "string" ? args.targetId.trim() : "";
  const targetType = args.targetType;
  const status = args.status;
  if (!targetId || targetId.length > 128 || !["completed", "pending", "processing"].includes(String(status))) {
    return false;
  }

  if (isAdminOrDirector || permissions.editAllRecords === true) return true;
  if (permissions.editPersonalRecords !== true) return false;
  if (targetType === "tasks") return ownsTask(targetId);
  if (targetType === "erp_records") return canAccessCase(targetId);
  return false;
}
