type EmployeePayrollIdentity = {
  id: number | string;
  staff_code?: string | null;
};

type PersistedPayrollIdentity = {
  id?: number | string | null;
  employee_id: number | string;
  staff_code?: string | null;
};

export function getSavedPayrollForEmployee<
  TPayroll extends PersistedPayrollIdentity,
>(
  employee: EmployeePayrollIdentity,
  payrolls: TPayroll[],
): TPayroll | undefined {
  return payrolls.find(
    (payroll) => String(payroll.employee_id) === String(employee.id),
  );
}

export function getSavedPayrollEntries<
  TEmployee extends EmployeePayrollIdentity,
  TPayroll extends PersistedPayrollIdentity,
>(
  employees: TEmployee[],
  payrolls: TPayroll[],
): Array<{ employee: TEmployee; payroll: TPayroll }> {
  return employees.flatMap((employee) => {
    const payroll = getSavedPayrollForEmployee(employee, payrolls);
    return payroll?.id != null ? [{ employee, payroll }] : [];
  });
}
