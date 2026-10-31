import { mapRoleToDb } from "./role";

export type HrPermissionFlags = {
  manageFinance?: boolean | number;
  manageHR?: boolean | number;
  manageUsers?: boolean | number;
};

const PAYROLL_READ_ROLES = new Set([
  "admin",
  "director",
  "deputyDirector",
  "controller",
  "accountant",
  "prosecutor",
]);

const HR_CREATED_ROLES = new Set([
  "user",
  "lawyer",
  "specialist",
  "legal_associate",
  "traineeLawyer",
  "intern",
  "consultant",
]);

export function canViewPayroll(role: string | undefined, permissions: HrPermissionFlags = {}): boolean {
  const mappedRole = mapRoleToDb(role);
  if (!mappedRole || mappedRole === "hr_admin") return false;
  return Boolean(permissions.manageUsers || permissions.manageFinance) || PAYROLL_READ_ROLES.has(mappedRole);
}

export function canCreateElevatedHrRole(role: string | undefined, permissions: HrPermissionFlags = {}): boolean {
  const mappedRole = mapRoleToDb(role);
  return mappedRole === "admin" || mappedRole === "director" || Boolean(permissions.manageUsers);
}

export function isAllowedHrCreatedRole(role: string | undefined): boolean {
  return HR_CREATED_ROLES.has(mapRoleToDb(role));
}
