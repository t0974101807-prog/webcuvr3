export const HR_INSURANCE_EVENT_TYPES = [
  "official_contract",
  "insurance_join",
  "insurance_increase",
  "insurance_decrease",
  "insurance_stop",
] as const;

export type HrInsuranceEventType = typeof HR_INSURANCE_EVENT_TYPES[number];

export interface WorkforcePeriod {
  startDate: string;
  endDate: string;
  year: number;
}

const inPeriod = (date: string, period: WorkforcePeriod) =>
  date >= period.startDate && date <= period.endDate;

function tenureGroup(startDate: string | undefined, asOfDate: string) {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return "Chưa có ngày vào làm";
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${asOfDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || start > end) return "Chưa có ngày vào làm";
  let years = end.getUTCFullYear() - start.getUTCFullYear();
  if (end.getUTCMonth() < start.getUTCMonth() || (end.getUTCMonth() === start.getUTCMonth() && end.getUTCDate() < start.getUTCDate())) years -= 1;
  if (years < 1) return "Dưới 1 năm";
  if (years < 3) return "1–2 năm";
  if (years < 5) return "3–4 năm";
  return "Từ 5 năm";
}

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  values.forEach(value => counts.set(value || "Chưa phân loại", (counts.get(value || "Chưa phân loại") || 0) + 1));
  return Array.from(counts, ([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "vi"));
}

export function buildWorkforceAnalytics(employees: any[], events: any[], period: WorkforcePeriod) {
  const sortedEvents = [...events]
    .filter(event => event.effective_date <= period.endDate)
    .sort((a, b) => a.effective_date.localeCompare(b.effective_date) || String(a.created_at || "").localeCompare(String(b.created_at || "")) || String(a.id).localeCompare(String(b.id)));
  const lastEventByEmployee = new Map<string, any>();
  const participation = new Map<string, boolean>();
  const activeInsuranceSince = new Map<string, string>();

  sortedEvents.forEach(event => {
    const employeeId = String(event.employee_id);
    lastEventByEmployee.set(employeeId, event);
    if (event.event_type === "insurance_join") {
      participation.set(employeeId, true);
      activeInsuranceSince.set(employeeId, event.effective_date);
    }
    if (event.event_type === "insurance_increase" || event.event_type === "insurance_decrease") participation.set(employeeId, true);
    if (event.event_type === "insurance_stop") {
      participation.set(employeeId, false);
      activeInsuranceSince.delete(employeeId);
    }
  });

  const periodEvents = events.filter(event => inPeriod(event.effective_date, period));
  const activeProfiles = Array.from(participation)
    .filter(([, active]) => active)
    .map(([id]) => {
      const event = lastEventByEmployee.get(id);
      const employee = employees.find(item => String(item.id) === id) || {};
      return {
        contractType: employee.contract_type || event?.contract_type || "Chưa phân loại",
        title: employee.title || event?.title || "Chưa phân loại",
        tenure: tenureGroup(employee.start_date || event?.start_date, period.endDate),
        insuranceTenure: activeInsuranceSince.has(id)
          ? tenureGroup(activeInsuranceSince.get(id), period.endDate)
          : "Thiếu mốc báo tăng BHXH",
      };
    });
  const workforceProfiles = employees
    .filter(employee => !employee.start_date || employee.start_date <= period.endDate)
    .map(employee => ({
      contractType: employee.contract_type || "Chưa phân loại",
      title: employee.title || "Chưa phân loại",
      tenure: tenureGroup(employee.start_date, period.endDate),
    }));

  const countEmployees = (source: any[], type: HrInsuranceEventType) => new Set(
    source.filter(event => event.event_type === type).map(event => String(event.employee_id)),
  ).size;
  const baseDelta = (types: HrInsuranceEventType[]) => periodEvents
    .filter(event => types.includes(event.event_type) && event.previous_base != null && event.new_base != null)
    .reduce((total, event) => total + Number(event.new_base) - Number(event.previous_base), 0);

  const monthlyTrend = Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    const monthEvents = events.filter(event => event.effective_date.startsWith(`${period.year}-${month}-`));
    return {
      month: `T${index + 1}`,
      officialContracts: countEmployees(monthEvents, "official_contract"),
      insuranceJoins: countEmployees(monthEvents, "insurance_join"),
      increases: countEmployees(monthEvents, "insurance_increase"),
      decreases: countEmployees(monthEvents, "insurance_decrease") + countEmployees(monthEvents, "insurance_stop"),
    };
  });

  return {
    activeParticipants: activeProfiles.length,
    officialContracts: countEmployees(periodEvents, "official_contract"),
    insuranceJoins: countEmployees(periodEvents, "insurance_join"),
    insuranceIncreases: countEmployees(periodEvents, "insurance_increase"),
    insuranceDecreases: countEmployees(periodEvents, "insurance_decrease"),
    insuranceStops: countEmployees(periodEvents, "insurance_stop"),
    baseIncrease: Math.max(0, baseDelta(["insurance_join", "insurance_increase"])),
    baseDecrease: Math.max(0, -baseDelta(["insurance_decrease", "insurance_stop"])),
    monthlyTrend,
    breakdowns: {
      contractType: countBy(activeProfiles.map(profile => profile.contractType)),
      title: countBy(activeProfiles.map(profile => profile.title)),
      tenure: countBy(activeProfiles.map(profile => profile.tenure)),
      insuranceTenure: countBy(activeProfiles.map(profile => profile.insuranceTenure)),
    },
    workforceBreakdowns: {
      contractType: countBy(workforceProfiles.map(profile => profile.contractType)),
      title: countBy(workforceProfiles.map(profile => profile.title)),
      tenure: countBy(workforceProfiles.map(profile => profile.tenure)),
    },
  };
}