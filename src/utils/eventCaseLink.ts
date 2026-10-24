import { getCanonicalCaseCode, formatCaseCode } from "./formatCaseCode";
import { getStableCaseId, resolveCaseIdentity } from "./caseIdentity";

type CaseRecord = Record<string, unknown>;
type EventCaseReference = {
  caseId?: unknown;
  case_id?: unknown;
  caseCode?: unknown;
  case_code?: unknown;
};

export type EventCaseLink =
  | { status: "unlinked"; caseId: ""; caseCode: "" }
  | { status: "linked"; caseId: string; caseCode: string }
  | { status: "invalid" | "ambiguous" | "mismatch" };

export function resolveEventCaseLink(
  records: CaseRecord[],
  event: EventCaseReference,
): EventCaseLink {
  const rawCaseId = String(event.caseId ?? event.case_id ?? "").trim();
  const rawCaseCode = String(event.caseCode ?? event.case_code ?? "").trim();
  const caseCode = rawCaseCode ? formatCaseCode(rawCaseCode) : "";

  if (rawCaseCode && caseCode === "—") return { status: "invalid" };
  if (!rawCaseId && !caseCode) {
    return { status: "unlinked", caseId: "", caseCode: "" };
  }

  const idResolution = rawCaseId ? resolveCaseIdentity(records, rawCaseId) : null;
  const codeResolution = caseCode ? resolveCaseIdentity(records, caseCode) : null;

  if (idResolution?.status === "ambiguous") return { status: "ambiguous" };
  if (codeResolution?.status === "ambiguous") {
    const idCaseCode = idResolution?.status === "found"
      ? getCanonicalCaseCode(idResolution.record)
      : "";
    if (idCaseCode !== caseCode) return { status: "ambiguous" };
  }

  if (idResolution?.status === "found") {
    const stableId = getStableCaseId(idResolution.record);
    if (!stableId) return { status: "invalid" };

    if (
      codeResolution?.status === "found" &&
      getStableCaseId(codeResolution.record) !== stableId
    ) {
      return { status: "mismatch" };
    }

    const canonicalCode = getCanonicalCaseCode(idResolution.record);
    if (caseCode && canonicalCode !== "—" && caseCode !== canonicalCode) {
      return { status: "mismatch" };
    }

    return {
      status: "linked",
      caseId: stableId,
      caseCode: canonicalCode === "—" ? caseCode : canonicalCode,
    };
  }

  if (rawCaseId) {
    if (codeResolution?.status === "found") return { status: "mismatch" };
    return { status: "linked", caseId: rawCaseId, caseCode: caseCode || "" };
  }

  if (codeResolution?.status === "found") {
    const stableId = getStableCaseId(codeResolution.record);
    if (!stableId) return { status: "invalid" };
    return {
      status: "linked",
      caseId: stableId,
      caseCode: getCanonicalCaseCode(codeResolution.record) || caseCode,
    };
  }

  return { status: "invalid" };
}
