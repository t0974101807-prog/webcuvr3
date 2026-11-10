export type IdentityCandidate = {
  id: string;
  name: string;
  idNumber: string;
  dob: string;
};

export type IdentityDifference = {
  field: "name" | "idNumber" | "dob";
  label: string;
  uploaded: string;
  system: string;
};

export function normalizeIdentityValue(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

function normalizeDateOfBirth(value: unknown): string {
  const date = String(value || "").trim();
  const dayFirst = date.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/);
  if (dayFirst) return `${dayFirst[3]}${dayFirst[2].padStart(2, "0")}${dayFirst[1].padStart(2, "0")}`;
  const yearFirst = date.match(/^(\d{4})[/. -](\d{1,2})[/. -](\d{1,2})$/);
  if (yearFirst) return `${yearFirst[1]}${yearFirst[2].padStart(2, "0")}${yearFirst[3].padStart(2, "0")}`;
  return normalizeIdentityValue(date);
}

export function findIdentityCandidate(
  uploaded: { name?: string; idNumber?: string; dob?: string },
  records: any[],
): { record: any; differences: IdentityDifference[] } | null {
  const idNumber = normalizeIdentityValue(uploaded.idNumber);
  const name = normalizeIdentityValue(uploaded.name);
  const dob = normalizeDateOfBirth(uploaded.dob);
  if (!idNumber && !name) return null;

  const record = records.find(candidate => {
    const recordId = normalizeIdentityValue(candidate.clientIdCard || candidate.client_id_card || candidate.idNumber);
    if (idNumber && recordId && idNumber === recordId) return true;
    const recordName = normalizeIdentityValue(candidate.clientName || candidate.client || candidate.name);
    const recordDob = normalizeDateOfBirth(candidate.clientDob || candidate.dob);
    return Boolean(name && name === recordName && dob && recordDob && dob === recordDob);
  });
  if (!record) return null;

  const systemValues = {
    name: String(record.clientName || record.client || record.name || "").trim(),
    idNumber: String(record.clientIdCard || record.client_id_card || record.idNumber || "").trim(),
    dob: String(record.clientDob || record.dob || "").trim(),
  };
  const uploadedValues = {
    name: String(uploaded.name || "").trim(),
    idNumber: String(uploaded.idNumber || "").trim(),
    dob: String(uploaded.dob || "").trim(),
  };
  const labels = { name: "Họ và tên", idNumber: "Số CCCD", dob: "Ngày sinh" };
  const differences = (Object.keys(labels) as Array<keyof typeof labels>)
    .filter(field => {
      const current = field === "dob" ? normalizeDateOfBirth(uploadedValues[field]) : normalizeIdentityValue(uploadedValues[field]);
      const existing = field === "dob" ? normalizeDateOfBirth(systemValues[field]) : normalizeIdentityValue(systemValues[field]);
      return Boolean(current && existing && current !== existing);
    })
    .map(field => ({
      field,
      label: labels[field],
      uploaded: uploadedValues[field],
      system: systemValues[field],
    }));

  return differences.length ? { record, differences } : null;
}
