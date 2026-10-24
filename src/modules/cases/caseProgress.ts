export interface CaseProgressStep {
  id: number | string;
  label: string;
  weight: number;
  completed: boolean;
}

export const DEFAULT_CASE_PROGRESS_STEPS: CaseProgressStep[] = [
  { id: 1, label: "Tiếp nhận thông tin & Xác minh yêu cầu", weight: 15, completed: false },
  { id: 2, label: "Thu thập chứng cứ & Tài liệu pháp lý", weight: 15, completed: false },
  { id: 3, label: "Soạn thảo văn bản, hồ sơ & Đơn từ", weight: 20, completed: false },
  { id: 4, label: "Nộp hồ sơ lên cơ quan có thẩm quyền", weight: 15, completed: false },
  { id: 5, label: "Thụ lý, theo dõi & Giải quyết vụ việc", weight: 15, completed: false },
  { id: 6, label: "Nhận kết quả & Bàn giao hồ sơ", weight: 20, completed: false }
];

export function getCaseProgressSummary(input: unknown) {
  const isValidStep = (step: unknown): step is CaseProgressStep => {
    if (!step || typeof step !== "object") return false;
    const candidate = step as Partial<CaseProgressStep>;
    return (typeof candidate.id === "string" || typeof candidate.id === "number")
      && typeof candidate.label === "string"
      && typeof candidate.weight === "number"
      && Number.isFinite(candidate.weight)
      && candidate.weight >= 0
      && typeof candidate.completed === "boolean";
  };
  const steps = Array.isArray(input) && input.length > 0 && input.every(isValidStep)
    ? input
    : DEFAULT_CASE_PROGRESS_STEPS;
  const completedWeight = steps.reduce((sum, step) => sum + (step.completed ? step.weight : 0), 0);
  const totalWeight = steps.reduce((sum, step) => sum + step.weight, 0);
  const completedCount = steps.filter((step) => step.completed).length;

  return {
    steps,
    completedCount,
    totalCount: steps.length,
    percent: totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0,
    isComplete: totalWeight > 0 && completedCount === steps.length
  };
}

export function isCaseCompletionStatus(status: unknown): boolean {
  if (typeof status !== "string") return false;
  const normalized = status.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
  return normalized.includes("hoan thanh") || normalized.includes("dong ho so");
}
