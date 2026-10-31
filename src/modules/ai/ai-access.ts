const AI_CHAT_ROLES = new Set([
  "admin", "director", "deputydirector", "deputy_director", "manager",
  "head_of_department", "lawyer", "legal_associate", "specialist",
  "accountant", "editor", "uploader", "consultant", "prosecutor",
  "staff", "employee", "operations", "hr", "human_resources"
]);

export function isAiChatRoleAllowed(role: string | undefined): boolean {
  return AI_CHAT_ROLES.has(String(role || "").trim().toLowerCase());
}
