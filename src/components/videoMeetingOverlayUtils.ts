export function appendUniqueOverlayNote(notes: string[], note: string): string[] {
  const trimmed = note.trim();
  if (!trimmed || notes.includes(trimmed)) return notes;
  return [...notes, trimmed];
}

export function buildMeetingTask(title: string, assignee: string, id: number) {
  return {
    id,
    title: title.trim(),
    due: "28/07/2026",
    assignee,
    done: false,
  };
}
