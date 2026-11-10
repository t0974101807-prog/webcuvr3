export interface CallAggregate {
  totalCalls: number;
  inboundCalls: number;
  outboundCalls: number;
  answeredInboundCalls: number;
  missedInboundCalls: number;
  answerRatePct: number;
  missedRatePct: number;
  averageAnsweredInboundTalkSeconds: number;
  recordedComplianceFlags: number;
  qualityReviewedCalls: number;
  qualityRatingCounts: {
    excellent: number;
    meetsStandard: number;
    needsImprovement: number;
    policyViolation: number;
  };
}

export const CALL_MANAGEMENT_ROLES = new Set([
  "admin",
  "director",
  "deputyDirector",
  "manager",
  "head_of_department",
  "controller",
  "prosecutor"
]);

const isAnswered = (status: unknown) =>
  ["CONNECTED", "ANSWERED", "ENDED"].includes(String(status || "").toUpperCase());

const isMissed = (status: unknown) =>
  ["MISSED", "NO_ANSWER"].includes(String(status || "").toUpperCase());

const isTruthyFlag = (value: unknown) => value === true || value === 1 || value === "1";

export function buildCallAccessScope(
  user: { role?: string; name?: string; username?: string; branch?: string },
  requestedOffice?: unknown
): { clause: string; params: string[] } {
  const params: string[] = [];
  const conditions: string[] = [];
  const role = user.role || "";
  const userName = String(user.name || user.username || "").trim();

  if (!CALL_MANAGEMENT_ROLES.has(role)) {
    if (userName) {
      conditions.push("(staffName = ? OR employee_id = ?)");
      params.push(userName, userName);
    } else {
      conditions.push("1 = 0");
    }
  } else if (role === "manager" || role === "head_of_department") {
    const branch = String(user.branch || "").trim();
    if (branch) {
      conditions.push("(branch = ? OR office_id = ?)");
      params.push(branch, branch);
    } else {
      conditions.push("1 = 0");
    }
  }

  if (requestedOffice && String(requestedOffice).toLowerCase() !== "all") {
    const office = String(requestedOffice);
    conditions.push("(branch = ? OR office_id = ?)");
    params.push(office, office);
  }

  return { clause: conditions.length ? conditions.join(" AND ") : "1 = 1", params };
}

export function calculateInboundAnswerRate(inboundCalls: number, answeredInboundCalls: number): number {
  return inboundCalls > 0
    ? Number(((answeredInboundCalls / inboundCalls) * 100).toFixed(1))
    : 0;
}

export function createCallAnalyticsAggregate(calls: any[]): CallAggregate {
  const aggregate: CallAggregate = {
    totalCalls: 0,
    inboundCalls: 0,
    outboundCalls: 0,
    answeredInboundCalls: 0,
    missedInboundCalls: 0,
    answerRatePct: 0,
    missedRatePct: 0,
    averageAnsweredInboundTalkSeconds: 0,
    recordedComplianceFlags: 0,
    qualityReviewedCalls: 0,
    qualityRatingCounts: {
      excellent: 0,
      meetsStandard: 0,
      needsImprovement: 0,
      policyViolation: 0
    }
  };
  let answeredInboundTalkSeconds = 0;

  for (const call of calls) {
    aggregate.totalCalls += 1;
    const direction = String(call.direction || (call.type === "incoming" ? "INBOUND" : "OUTBOUND")).toUpperCase();
    const inbound = direction === "INBOUND" || direction === "INCOMING";
    if (inbound) {
      aggregate.inboundCalls += 1;
      if (isAnswered(call.status)) {
        aggregate.answeredInboundCalls += 1;
        answeredInboundTalkSeconds += Number(call.duration) || 0;
      } else if (isMissed(call.status) || call.type === "missed") {
        aggregate.missedInboundCalls += 1;
      }
    } else {
      aggregate.outboundCalls += 1;
    }

    if (isTruthyFlag(call.isViolated)) aggregate.recordedComplianceFlags += 1;

    const rating = String(call.qcRating || "").trim();
    if (rating) {
      aggregate.qualityReviewedCalls += 1;
      if (rating.startsWith("A+")) aggregate.qualityRatingCounts.excellent += 1;
      else if (rating.startsWith("A ")) aggregate.qualityRatingCounts.meetsStandard += 1;
      else if (rating.startsWith("B ")) aggregate.qualityRatingCounts.needsImprovement += 1;
      else if (rating.startsWith("C ")) aggregate.qualityRatingCounts.policyViolation += 1;
    }
  }

  aggregate.answerRatePct = calculateInboundAnswerRate(
    aggregate.inboundCalls,
    aggregate.answeredInboundCalls
  );
  aggregate.missedRatePct = aggregate.inboundCalls > 0
    ? Number(((aggregate.missedInboundCalls / aggregate.inboundCalls) * 100).toFixed(1))
    : 0;
  aggregate.averageAnsweredInboundTalkSeconds = aggregate.answeredInboundCalls > 0
    ? Math.round(answeredInboundTalkSeconds / aggregate.answeredInboundCalls)
    : 0;
  return aggregate;
}

export function toSafeAiMetrics(aggregate: CallAggregate): CallAggregate {
  const count = (value: unknown) => {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 0;
  };
  return {
    totalCalls: count(aggregate.totalCalls),
    inboundCalls: count(aggregate.inboundCalls),
    outboundCalls: count(aggregate.outboundCalls),
    answeredInboundCalls: count(aggregate.answeredInboundCalls),
    missedInboundCalls: count(aggregate.missedInboundCalls),
    answerRatePct: count(aggregate.answerRatePct),
    missedRatePct: count(aggregate.missedRatePct),
    averageAnsweredInboundTalkSeconds: count(aggregate.averageAnsweredInboundTalkSeconds),
    recordedComplianceFlags: count(aggregate.recordedComplianceFlags),
    qualityReviewedCalls: count(aggregate.qualityReviewedCalls),
    qualityRatingCounts: {
      excellent: count(aggregate.qualityRatingCounts.excellent),
      meetsStandard: count(aggregate.qualityRatingCounts.meetsStandard),
      needsImprovement: count(aggregate.qualityRatingCounts.needsImprovement),
      policyViolation: count(aggregate.qualityRatingCounts.policyViolation)
    }
  };
}

export function buildCallAiSummaryPrompt(aggregate: CallAggregate): string {
  const metrics = toSafeAiMetrics(aggregate);
  return [
    "Respond in concise, professional Vietnamese with a call-center performance, quality, and compliance summary based only on these anonymized aggregate counts.",
    "Do not infer individual behavior, identify people, claim transcript/audio review, or treat recorded compliance flags as independently verified findings.",
    "Explicitly state that no call audio, transcripts, recordings, caller or agent details, or per-call records were analyzed.",
    `Aggregate metrics JSON: ${JSON.stringify(metrics)}`
  ].join("\n");
}

export function getCallPageData(response: unknown): any[] {
  if (Array.isArray(response)) return response;
  if (response && typeof response === "object" && Array.isArray((response as any).data)) {
    return (response as any).data;
  }
  return [];
}

export function updateCallPage(current: any[], response: unknown, append: boolean): any[] {
  const nextPage = getCallPageData(response);
  return append ? [...current, ...nextPage] : nextPage;
}
