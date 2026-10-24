export const getPayrollTaxBrackets = (language: "vi" | "en") => [
  {
    label: language === "vi" ? "Đến 10 triệu" : "Up to 10M",
    rate: 5,
    max: 10_000_000,
  },
  {
    label: language === "vi" ? "Trên 10 triệu đến 30 triệu" : "Over 10M to 30M",
    rate: 10,
    max: 20_000_000,
  },
  {
    label: language === "vi" ? "Trên 30 triệu đến 50 triệu" : "Over 30M to 50M",
    rate: 20,
    max: 20_000_000,
  },
  {
    label: language === "vi" ? "Trên 50 triệu đến 100 triệu" : "Over 50M to 100M",
    rate: 30,
    max: 50_000_000,
  },
  {
    label: language === "vi" ? "Trên 100 triệu" : "Over 100M",
    rate: 35,
    max: Infinity,
  },
];

export const calculatePayrollTaxes = (gross: number, dependents: number) => {
  const baseSalary = 2340000;
  const regionMinWage = 4960000;
  const bhxh_bhyt_cap = baseSalary * 20;
  const bhtn_cap = regionMinWage * 20;

  const bhxh_bhyt =
    Math.min(gross, bhxh_bhyt_cap) * 0.08 +
    Math.min(gross, bhxh_bhyt_cap) * 0.015;
  const bhtn = Math.min(gross, bhtn_cap) * 0.01;
  const insurance = Math.round(bhxh_bhyt + bhtn);

  const personalDeduction = 15500000;
  const dependentDeduction = 6200000 * dependents;
  const taxableIncome = gross - insurance - personalDeduction - dependentDeduction;
  let tax = 0;
  let remainingTaxableIncome = Math.max(0, taxableIncome);
  for (const bracket of getPayrollTaxBrackets("en")) {
    const amount = Math.min(remainingTaxableIncome, bracket.max);
    tax += amount * (bracket.rate / 100);
    remainingTaxableIncome = Math.max(0, remainingTaxableIncome - bracket.max);
  }

  return { insurance, tax: Math.round(tax) };
};

export const calculateFullPayroll = (data: any) => {
  const calcs = calculatePayrollTaxes(data.gross || 0, data.dependents || 0);
  data.insurance = calcs.insurance;
  data.tax = calcs.tax;

  const totalSalary =
    (data.gross || 0) +
    (data.food_allowance || 0) +
    (data.gas_allowance || 0) +
    (data.phone_allowance || 0);
  data.total_salary = totalSalary;
  data.net =
    totalSalary +
    (data.other_benefits || 0) +
    (data.bonus || 0) -
    (data.violations || 0) -
    (data.insurance || 0) -
    (data.tax || 0);
  return data;
};
