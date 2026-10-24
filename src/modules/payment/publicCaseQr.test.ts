import assert from "node:assert/strict";
import { test } from "node:test";
import {
  toPublicCaseQrPaymentEvaluation,
  toPublicCaseQrRecord
} from "./publicCaseQr";

test("limits public case QR records to fields rendered by the public viewer", () => {
  const result = toPublicCaseQrRecord({
    id: "CASE-1",
    code: "HS-2026-001",
    caseCode: "HS-2026-001",
    case_code: "HS-2026-001",
    systemId: "internal-system-key",
    title: "Civil matter",
    category: "Civil",
    client: "Client",
    mainAssignee: "Lawyer",
    status: "Processing",
    priority: "Normal",
    date: "2026-10-05",
    updated_at: "2026-10-05T08:00:00Z",
    workStatus: "Received",
    timeline: [{
      title: "Received",
      description: "Public update",
      date: "2026-10-05",
      internalNote: "Confidential"
    }],
    clientPhone: "0900000000",
    confidentialNotes: "Internal only"
  });

  assert.deepEqual(result, {
    id: "CASE-1",
    code: "HS-2026-001",
    caseCode: "HS-2026-001",
    case_code: "HS-2026-001",
    title: "Civil matter",
    category: "Civil",
    client: "Client",
    mainAssignee: "Lawyer",
    status: "Processing",
    priority: "Normal",
    date: "2026-10-05",
    updated_at: "2026-10-05T08:00:00Z",
    workStatus: "Received",
    timeline: [{
      title: "Received",
      description: "Public update",
      date: "2026-10-05"
    }]
  });
});

test("limits public payment QR data to payment totals and current payment instructions", () => {
  const result = toPublicCaseQrPaymentEvaluation({
    has_pending_payment: true,
    active_schedule: {
      vietqr_url: "https://payments.example/qr",
      payment_ref: "PAY-1",
      amount: 500000,
      case_id: "CASE-1",
      bank_account: "123456"
    },
    payment_summary: {
      status: "Pending",
      paid_amount: 100000,
      remaining_amount: 400000,
      client_name: "Client",
      contract_value: 900000
    },
    all_schedules: [{ payment_ref: "OLD-PAYMENT" }]
  });

  assert.deepEqual(result, {
    has_pending_payment: true,
    active_schedule: {
      vietqr_url: "https://payments.example/qr",
      payment_ref: "PAY-1"
    },
    payment_summary: {
      status: "Pending",
      paid_amount: 100000,
      remaining_amount: 400000
    }
  });
});
