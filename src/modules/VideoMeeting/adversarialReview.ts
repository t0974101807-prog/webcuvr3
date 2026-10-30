export const ADVERSARIAL_REVIEW_CATEGORIES = [
  "Doanh nghiệp & Đầu tư",
  "Dân sự",
  "Hành chính",
  "Hình sự",
  "Hôn nhân & Gia đình",
  "Khác",
  "Kinh doanh & Thương mại",
  "Lao động",
  "Tư vấn pháp luật",
  "Đất đai & Bất động sản",
] as const;

export type AdversarialReviewCategory = typeof ADVERSARIAL_REVIEW_CATEGORIES[number];

export type ReviewRolePair = {
  caseSide: string;
  opposingSide: string;
};

export type ReviewCandidate = {
  id: number;
  name: string;
  role: string;
  department?: string;
  group?: string;
  accountType?: string;
};

export const REVIEW_ROLE_MAP: Record<AdversarialReviewCategory, ReviewRolePair> = {
  "Hình sự": {
    caseSide: "Người bào chữa/người bảo vệ",
    opposingSide: "Kiểm sát viên/Viện kiểm sát",
  },
  "Hành chính": {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho người khởi kiện",
    opposingSide: "Cơ quan nhà nước/người bị kiện",
  },
  "Dân sự": {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho nguyên đơn",
    opposingSide: "Người bảo vệ quyền và lợi ích hợp pháp cho bị đơn",
  },
  "Hôn nhân & Gia đình": {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho nguyên đơn",
    opposingSide: "Người bảo vệ quyền và lợi ích hợp pháp cho bị đơn",
  },
  "Kinh doanh & Thương mại": {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho nguyên đơn",
    opposingSide: "Người bảo vệ quyền và lợi ích hợp pháp cho bị đơn",
  },
  "Lao động": {
    caseSide: "Người bảo vệ quyền và lợi ích hợp pháp cho nguyên đơn",
    opposingSide: "Người bảo vệ quyền và lợi ích hợp pháp cho bị đơn",
  },
  "Doanh nghiệp & Đầu tư": {
    caseSide: "Bên yêu cầu",
    opposingSide: "Bên đối nghị",
  },
  "Đất đai & Bất động sản": {
    caseSide: "Bên yêu cầu",
    opposingSide: "Bên đối nghị",
  },
  "Tư vấn pháp luật": {
    caseSide: "Bên yêu cầu",
    opposingSide: "Bên đối nghị",
  },
  "Khác": {
    caseSide: "Bên yêu cầu",
    opposingSide: "Bên đối nghị",
  },
};

export type AdversarialAssignment = {
  leadReviewer: ReviewCandidate;
  supportReviewers: ReviewCandidate[];
};

const LAWYER_ROLES = new Set(["lawyer", "prosecutor", "traineeLawyer"]);
const LEGAL_SPECIALIST_ROLES = new Set(["specialist", "legal_assistant", "legal_associate", "consultant"]);

export function getReviewCandidateGroup(candidate: Pick<ReviewCandidate, "role" | "department" | "group">): string {
  if (candidate.group?.trim()) return candidate.group.trim();
  if (LAWYER_ROLES.has(candidate.role)) return "Luật sư";
  if (LEGAL_SPECIALIST_ROLES.has(candidate.role)) return "Chuyên viên pháp lý";
  if (candidate.department?.trim()) return candidate.department.trim();
  return "Nhân sự khác";
}

export function getReviewCandidateGroups(candidates: readonly ReviewCandidate[]): string[] {
  return [...new Set(candidates.map(getReviewCandidateGroup))];
}

export function getReviewRolePair(category: string): ReviewRolePair | null {
  return Object.prototype.hasOwnProperty.call(REVIEW_ROLE_MAP, category)
    ? REVIEW_ROLE_MAP[category as AdversarialReviewCategory]
    : null;
}

export function selectReviewAssignment(
  candidates: readonly ReviewCandidate[],
  primaryUserId: number,
  supportCount = 0,
  random = Math.random,
  selectedGroups?: readonly string[],
): AdversarialAssignment | null {
  const eligible = candidates
    .filter((candidate) => candidate.id !== primaryUserId)
    .filter((candidate) => candidate.accountType === undefined || candidate.accountType === "INTERNAL")
    .filter((candidate) => !selectedGroups?.length || selectedGroups.includes(getReviewCandidateGroup(candidate)))
    .filter((candidate, index, list) => list.findIndex((item) => item.id === candidate.id) === index);
  if (eligible.length === 0) return null;

  const boundedSupportCount = Math.max(0, Math.min(Math.floor(supportCount), eligible.length - 1));
  const leadIndex = Math.min(eligible.length - 1, Math.floor(random() * eligible.length));
  const leadReviewer = eligible[leadIndex];
  const remaining = eligible.filter((_, index) => index !== leadIndex);
  const supportReviewers: ReviewCandidate[] = [];
  while (supportReviewers.length < boundedSupportCount && remaining.length > 0) {
    const index = Math.min(remaining.length - 1, Math.floor(random() * remaining.length));
    supportReviewers.push(remaining.splice(index, 1)[0]);
  }
  return { leadReviewer, supportReviewers };
}
