export type ConsultationCallLogIdentity = {
  id?: unknown;
  name?: unknown;
  phone?: unknown;
};

export function normalizeConsultationCallLog<T extends ConsultationCallLogIdentity>(
  log: T,
): T & { id: string; name: string; phone: string } {
  return {
    ...log,
    id: String(log.id ?? ""),
    name: String(log.name ?? ""),
    phone: String(log.phone ?? ""),
  };
}
