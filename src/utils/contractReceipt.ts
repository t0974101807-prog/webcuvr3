type ContractRecord = {
  contractId?: unknown;
  contractDetails?: {
    contractCode?: unknown;
    contractStatus?: unknown;
  } | null;
} | null;

export function shouldOpenCaseReceipt(record: ContractRecord, previousRecord?: ContractRecord): boolean {
  return Boolean(record?.contractId || record?.contractDetails?.contractCode)
    && record?.contractDetails?.contractStatus === "signed"
    && previousRecord?.contractDetails?.contractStatus !== "signed";
}
