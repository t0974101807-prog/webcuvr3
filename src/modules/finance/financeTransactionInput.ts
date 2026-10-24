export type FinanceTransactionInput = {
  type: "thu" | "chi";
  amount: number;
  category: string;
  description: string;
  date: string;
};

type FinanceTransactionInputResult =
  | { success: true; data: FinanceTransactionInput }
  | { success: false; error: string };

export function parseFinanceTransactionInput(input: unknown): FinanceTransactionInputResult {
  if (typeof input !== "object" || input === null) {
    return { success: false, error: "Dữ liệu giao dịch không hợp lệ." };
  }

  const body = input as Record<string, unknown>;
  const type = body.type;
  const amount = typeof body.amount === "number" || typeof body.amount === "string"
    ? Number(body.amount)
    : Number.NaN;
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const date = typeof body.date === "string" ? body.date : "";
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00.000Z`) : null;

  if (type !== "thu" && type !== "chi") {
    return { success: false, error: "Loại giao dịch phải là thu hoặc chi." };
  }
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { success: false, error: "Số tiền giao dịch phải là số nguyên dương hợp lệ." };
  }
  if (!category || category.length > 100) {
    return { success: false, error: "Hạng mục giao dịch không hợp lệ." };
  }
  if (!description || description.length > 2000) {
    return { success: false, error: "Mô tả giao dịch không hợp lệ." };
  }
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return { success: false, error: "Ngày giao dịch không hợp lệ." };
  }

  return {
    success: true,
    data: { type, amount, category, description, date },
  };
}
