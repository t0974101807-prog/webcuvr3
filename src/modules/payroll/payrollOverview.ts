type PayrollOverviewRow = {
  id?: number | string;
  is_virtual?: boolean;
  user_id: number | string;
  user_name?: string;
  name?: string;
  net?: number | string | null;
};

type PayrollEvaluationRow = {
  id?: number | string;
  is_virtual?: boolean;
  user_id?: number | string | null;
  bonus_amount?: number | string | null;
};

export function isVirtualPayrollRow(row: {
  id?: number | string;
  is_virtual?: boolean;
}) {
  return row.is_virtual === true || (typeof row.id === "number" && row.id < 0);
}

export function getPayrollOverview(
  payrolls: PayrollOverviewRow[],
  evaluations: PayrollEvaluationRow[],
) {
  const recordedPayrolls = payrolls.filter(
    (payroll) => !isVirtualPayrollRow(payroll),
  );
  const recordedEvaluations = evaluations.filter(
    (evaluation) => !isVirtualPayrollRow(evaluation),
  );

  const chartData = recordedPayrolls.map((payroll) => {
    const evaluation = recordedEvaluations.find(
      (item) => item.user_id === payroll.user_id,
    );
    const salary = Number(payroll.net) || 0;
    const bonus = Number(evaluation?.bonus_amount) || 0;

    return {
      name: payroll.user_name || payroll.name || `User ${payroll.user_id}`,
      salary,
      bonus,
      total: salary + bonus,
    };
  });

  return {
    recordedPayrolls,
    recordedEvaluations,
    highestSalary: recordedPayrolls.length
      ? Math.max(...recordedPayrolls.map((payroll) => Number(payroll.net) || 0))
      : null,
    highestBonus: recordedEvaluations.length
      ? Math.max(
          ...recordedEvaluations.map(
            (evaluation) => Number(evaluation.bonus_amount) || 0,
          ),
        )
      : null,
    chartData: chartData.sort((a, b) => b.total - a.total).slice(0, 10),
  };
}
