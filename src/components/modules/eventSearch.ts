export type SearchableEvent = {
  title?: unknown;
  type?: unknown;
  location?: unknown;
  notes?: unknown;
  date?: unknown;
  startDate?: unknown;
  start?: unknown;
  startTime?: unknown;
  end?: unknown;
  endTime?: unknown;
};

function normalizeSearchText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export function filterEventsBySearch<T extends SearchableEvent>(events: T[], query: string): T[] {
  const normalizedQuery = normalizeSearchText(query.trim());
  if (!normalizedQuery) return events;

  return events.filter((event) => {
    const searchableText = [
      event.title,
      event.type,
      event.location,
      event.notes,
      event.date,
      event.startDate,
      event.start,
      event.startTime,
      event.end,
      event.endTime,
    ]
      .map(normalizeSearchText)
      .join(" ");

    return searchableText.includes(normalizedQuery);
  });
}
