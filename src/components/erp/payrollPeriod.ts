export function getCurrentPayrollPeriod(now: Date = new Date()) {
  return {
    month: String(now.getMonth() + 1),
    year: String(now.getFullYear()),
  };
}
