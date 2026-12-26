export type OrgChartUser = {
  id: number | string;
  name?: string | null;
  username?: string | null;
  title?: string | null;
  role?: string | null;
  account_type?: string | null;
  manager_id?: number | string | null;
  practice_areas?: string | null;
  branch?: string | null;
  avatar?: string | null;
};

export type OrgChartNode = {
  id: string;
  name: string;
  title: string;
  department: string;
  branch: string;
  avatar: string;
  children: OrgChartNode[];
};

const EXTERNAL_TYPES = new Set(["customer", "client", "partner"]);

export function isInternalOrgChartUser(user: OrgChartUser): boolean {
  const accountType = String(user.account_type || "").trim().toLowerCase();
  const role = String(user.role || "").trim().toLowerCase();
  if (EXTERNAL_TYPES.has(accountType) || EXTERNAL_TYPES.has(role)) return false;
  if (accountType === "INTERNAL" || accountType === "internal") return true;
  return !EXTERNAL_TYPES.has(accountType) && role !== "customer" && role !== "client" && role !== "partner";
}

export function deriveOrgChartFromUsers(users: OrgChartUser[], fallbackName = "Ban Giám đốc"): OrgChartNode | null {
  const internalUsers = users.filter(isInternalOrgChartUser);
  if (internalUsers.length === 0) return null;

  const byId = new Map(internalUsers.map((user) => [String(user.id), user]));
  const childrenByManager = new Map<string, OrgChartUser[]>();

  for (const user of internalUsers) {
    const managerId = user.manager_id == null ? "" : String(user.manager_id).trim();
    if (!managerId || !byId.has(managerId)) continue;
    const children = childrenByManager.get(managerId) || [];
    children.push(user);
    childrenByManager.set(managerId, children);
  }

  const hasParent = new Set<string>();
  for (const [managerId, children] of childrenByManager) {
    if (!byId.has(managerId)) continue;
    for (const child of children) hasParent.add(String(child.id));
  }

  const roots = internalUsers.filter((user) => !hasParent.has(String(user.id)));
  if (roots.length === 0) roots.push(internalUsers[0]);

  const executiveRoles = new Set(["admin", "director", "deputydirector", "deputy_director", "head_of_department", "manager"]);
  roots.sort((a, b) => {
    const aExec = executiveRoles.has(String(a.role || "").toLowerCase()) ? 0 : 1;
    const bExec = executiveRoles.has(String(b.role || "").toLowerCase()) ? 0 : 1;
    return aExec - bExec;
  });

  const root = roots[0];
  const visited = new Set<string>();

  const buildNode = (user: OrgChartUser): OrgChartNode => {
    const id = String(user.id);
    const name = String(user.name || user.username || `Nhân sự ${id}`).trim();
    visited.add(id);
    const childUsers = (childrenByManager.get(id) || []).filter((child) => !visited.has(String(child.id)));

    return {
      id,
      name,
      title: String(user.title || "Nhân viên").trim(),
      department: String(user.practice_areas || user.branch || "Chưa phân phòng").trim(),
      branch: String(user.branch || "Chưa xác định").trim(),
      avatar: String(user.avatar || "").trim(),
      children: childUsers.map(buildNode),
    };
  };

  return buildNode(root);
}

export function flattenOrgChart(node: OrgChartNode | null): OrgChartNode[] {
  if (!node) return [];
  return [node, ...node.children.flatMap(flattenOrgChart)];
}
