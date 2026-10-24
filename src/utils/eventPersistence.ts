type PersistedEvent = Record<string, unknown> & { id: string | number };

const persistedEventFields = [
  "title",
  "date",
  "startDate",
  "start",
  "startTime",
  "end",
  "endTime",
  "type",
  "location",
  "priority",
  "allDay",
  "reminder",
  "notes",
  "color",
  "icon",
  "participants",
  "caseId",
  "caseCode",
  "case_id",
  "case_code",
] as const;

export function findUpdatedEvents<T extends PersistedEvent>(previous: T[], next: T[]): T[] {
  const previousById = new Map(previous.map((event) => [String(event.id), event]));

  return next.filter((event) => {
    const original = previousById.get(String(event.id));
    if (!original) return false;
    return persistedEventFields.some(
      (field) => JSON.stringify(original[field]) !== JSON.stringify(event[field])
    );
  });
}
