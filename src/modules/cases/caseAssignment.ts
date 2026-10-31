export type AssignmentMode = "area" | "random";
export const MAX_CASE_ASSIGNMENT_BATCH = 250;

export interface AssignableCase {
  id: string;
  category?: string;
  practice_area?: string;
  module?: string;
  mainAssignee?: string;
  assignee2?: string;
}

export interface AssignmentStaff {
  id: string | number;
  name: string;
  username: string;
  practice_areas?: string;
}

export interface CaseAssignment {
  caseId: string;
  staff: AssignmentStaff;
  areaFallback: boolean;
  cursorScope: string;
  nextUserId: string;
}

export function normalizeAssignmentArea(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

function areaTokens(value: unknown): Set<string> {
  if (Array.isArray(value)) {
    return new Set(value.map(normalizeAssignmentArea).filter(Boolean));
  }
  return new Set(
    String(value ?? "")
      .split(/[,;|/]/)
      .map(normalizeAssignmentArea)
      .filter(Boolean),
  );
}

function getCaseArea(record: AssignableCase): string {
  return String(record.practice_area || record.category || record.module || "").trim();
}

export function planRoleAssignments(
  records: readonly AssignableCase[],
  staff: readonly AssignmentStaff[],
  mode: AssignmentMode,
  role: "lawyer" | "specialist",
  nextUserByScope: Map<string, string>,
  currentLoadByName: Map<string, number>,
  randomIndex: (maximum: number) => number,
): CaseAssignment[] {
  if (!staff.length) throw new Error(`Không có ${role === "lawyer" ? "luật sư" : "chuyên viên"} đủ điều kiện.`);

  const loads = new Map(currentLoadByName);
  return records.map((record) => {
    const area = getCaseArea(record);
    const normalizedArea = normalizeAssignmentArea(area);
    const matchingStaff = mode === "area" && normalizedArea
      ? staff.filter((person) => areaTokens(person.practice_areas).has(normalizedArea))
      : [];
    const areaFallback = mode === "area" && (!normalizedArea || matchingStaff.length === 0);
    const pool = matchingStaff.length ? matchingStaff : [...staff];
    let selectedIndex: number;
    let cursorScope = "all";

    if (mode === "random") {
      selectedIndex = randomIndex(pool.length);
    } else {
      cursorScope = matchingStaff.length ? normalizedArea : "all";
      const minimumLoad = Math.min(...pool.map((person) => loads.get(person.name) || 0));
      const leastLoaded = pool.filter((person) => (loads.get(person.name) || 0) === minimumLoad);
      const currentUserId = nextUserByScope.get(cursorScope);
      const cursorIndex = leastLoaded.findIndex((person) => String(person.id) === currentUserId);
      const startIndex = cursorIndex >= 0 ? cursorIndex : 0;
      selectedIndex = pool.indexOf(leastLoaded[startIndex]);
      const nextPoolIndex = (selectedIndex + 1) % pool.length;
      nextUserByScope.set(cursorScope, String(pool[nextPoolIndex].id));
    }

    const selected = pool[selectedIndex];
    if (!selected) throw new Error("Không thể xác định nhân sự được phân công.");
    loads.set(selected.name, (loads.get(selected.name) || 0) + 1);
    return {
      caseId: String(record.id),
      staff: selected,
      areaFallback,
      cursorScope,
      nextUserId: nextUserByScope.get(cursorScope) || String(selected.id),
    };
  });
}

export function orderCasesForAssignment<T extends AssignableCase>(
  records: readonly T[],
  order: AssignmentMode,
  randomIndex: (maximum: number) => number,
): T[] {
  const ordered = [...records];
  if (order === "area") {
    return ordered.sort((left, right) =>
      normalizeAssignmentArea(getCaseArea(left)).localeCompare(normalizeAssignmentArea(getCaseArea(right)))
      || String(left.id).localeCompare(String(right.id)),
    );
  }

  for (let index = ordered.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
  }
  return ordered;
}
