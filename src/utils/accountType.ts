import { mapRoleToDb } from "./role";

export type AccountType = "INTERNAL" | "PARTNER" | "CUSTOMER";

export function getAccountType(userOrRole: any): AccountType {
  const accountType = typeof userOrRole === "object"
    ? String(userOrRole?.account_type || userOrRole?.accountType || "").toUpperCase()
    : "";
  if (accountType === "INTERNAL" || accountType === "PARTNER" || accountType === "CUSTOMER") {
    return accountType;
  }

  const role = typeof userOrRole === "string" ? userOrRole : userOrRole?.role;
  if (!role || typeof role !== "string") return "CUSTOMER";
  const normalizedRole = role.toLowerCase().trim();
  if (["client", "customer", "user", "người dùng", "nguoi dung", "khách hàng", "khach hang"].includes(normalizedRole)) {
    return "CUSTOMER";
  }
  if (["partner", "đối tác", "doi tac"].includes(normalizedRole)) {
    return "PARTNER";
  }
  return "INTERNAL";
}

export function isExternalAccount(user: any): boolean {
  return getAccountType(user) !== "INTERNAL";
}

export function isInternalAccount(user: any): boolean {
  return getAccountType(user) === "INTERNAL";
}

export function isInternalManagementAccount(user: any): boolean {
  if (!isInternalAccount(user)) return false;
  const role = mapRoleToDb(user?.role);
  return ["admin", "director", "deputyDirector", "controller", "manager", "head_of_department"].includes(role)
    || String(user?.username || "").toLowerCase() === "admin";
}

export function canAccessClientPortal(user: any): boolean {
  if (isInternalManagementAccount(user)) return true;
  const accountType = String(user?.account_type || user?.accountType || "").toUpperCase();
  const role = String(user?.role || "").toLowerCase().trim();
  return accountType === "CUSTOMER"
    || accountType === "PARTNER"
    || ["client", "customer", "partner"].includes(role);
}
