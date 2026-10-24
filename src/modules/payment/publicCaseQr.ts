type JsonRecord = Record<string, unknown>;

const CASE_FIELDS = [
  "id",
  "code",
  "caseCode",
  "case_code",
  "title",
  "category",
  "client",
  "mainAssignee",
  "status",
  "priority",
  "date",
  "created_at",
  "updated_at",
  "workStatus"
] as const;

const TIMELINE_FIELDS = ["id", "title", "name", "date", "created_at", "status", "description"] as const;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pickFields(source: JsonRecord, fields: readonly string[]): JsonRecord {
  return Object.fromEntries(fields
    .filter((field) => Object.prototype.hasOwnProperty.call(source, field))
    .map((field) => [field, source[field]]));
}

export function toPublicCaseQrRecord(record: JsonRecord): JsonRecord {
  const result = pickFields(record, CASE_FIELDS);
  if (Array.isArray(record.timeline)) {
    result.timeline = record.timeline
      .filter(isJsonRecord)
      .map((event) => pickFields(event, TIMELINE_FIELDS));
  }
  return result;
}

export function toPublicCaseQrPaymentEvaluation(evaluation: JsonRecord): JsonRecord {
  const result: JsonRecord = {};
  if (typeof evaluation.has_pending_payment === "boolean") {
    result.has_pending_payment = evaluation.has_pending_payment;
  }
  if (isJsonRecord(evaluation.active_schedule)) {
    result.active_schedule = pickFields(evaluation.active_schedule, ["vietqr_url", "payment_ref"]);
  } else if (evaluation.active_schedule === null) {
    result.active_schedule = null;
  }
  if (isJsonRecord(evaluation.payment_summary)) {
    result.payment_summary = pickFields(evaluation.payment_summary, ["status", "paid_amount", "remaining_amount"]);
  } else if (evaluation.payment_summary === null) {
    result.payment_summary = null;
  }
  return result;
}
