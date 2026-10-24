export function normalizeClientMatchValue(value: any): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/\s+/g, '')
    .trim()
    .toLowerCase();
}

export function matchesLinkedCaseId(record: any, user: any): boolean {
  if (!record || !user) return false;

  const caseId = normalizeClientMatchValue(user.case_id);
  if (!caseId) return false;

  const recordIds = [record.id, record.systemId, record.contractId, record.authContractId]
    .map(normalizeClientMatchValue)
    .filter(Boolean);
  return recordIds.includes(caseId);
}

export function matchesClientRecord(
  record: any,
  user: any,
  options: { allowNameFallback?: boolean } = {},
): boolean {
  if (!record || !user) return false;

  const normalized = (values: any[]) => values.map(normalizeClientMatchValue).filter(Boolean);
  if (matchesLinkedCaseId(record, user)) return true;

  const recordPhones = normalized([
    record.clientPhone,
    record.contractDetails?.requesterPhone,
    record.contractDetails?.customerPhone,
    record.contractDetails?.obligorPhone,
  ]);
  const userPhone = normalizeClientMatchValue(user.phone || user.mobile);
  if (userPhone && recordPhones.includes(userPhone)) return true;

  const recordTaxIds = normalized([
    record.taxCode,
    record.taxId,
    record.contractDetails?.customerTaxCode,
    record.contractDetails?.obligorTaxCode,
    record.contractDetails?.customerBusinessId,
    record.contractDetails?.obligorBusinessId,
  ]);
  const userTaxId = normalizeClientMatchValue(
    user.taxCode || user.tax_id || user.taxId || user.businessId || user.mst,
  );
  if (userTaxId && recordTaxIds.includes(userTaxId)) return true;

  const recordIdCards = normalized([
    record.clientIdCard,
    record.contractDetails?.requesterIdCard,
    record.contractDetails?.customerIdCard,
    record.contractDetails?.obligorIdCard,
  ]);
  const userIdCards = normalized([
    user.clientIdCard,
    user.idCard,
    user.id_card,
    user.cccd,
    user.username,
  ]);
  if (recordIdCards.some((idCard) => userIdCards.includes(idCard))) return true;

  if (options.allowNameFallback === false) return false;

  const userName = normalizeClientMatchValue(user.name || user.username);
  const recordNames = normalized([
    record.client,
    record.clientName,
    record.client_name,
    record.contractDetails?.requesterName,
    record.contractDetails?.customerName,
    record.contractDetails?.obligorName,
  ]);
  const hasConflictingPhone = Boolean(userPhone && recordPhones.length && !recordPhones.includes(userPhone));
  const hasConflictingTaxId = Boolean(userTaxId && recordTaxIds.length && !recordTaxIds.includes(userTaxId));
  const hasConflictingIdCard = Boolean(
    userIdCards.length
    && recordIdCards.length
    && !recordIdCards.some((idCard) => userIdCards.includes(idCard)),
  );

  return Boolean(
    userName
    && recordNames.includes(userName)
    && !hasConflictingPhone
    && !hasConflictingTaxId
    && !hasConflictingIdCard,
  );
}
