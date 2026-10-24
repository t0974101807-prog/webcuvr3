export type InternalChatMessage = {
  id?: string | number;
  created_at?: string;
};

export function mergeInternalMessages<T extends InternalChatMessage>(current: T[], incoming: T[]): T[] {
  const messagesById = new Map<string, T>();
  const messagesWithoutId: T[] = [];

  for (const message of [...current, ...incoming]) {
    if (message.id == null) {
      messagesWithoutId.push(message);
    } else {
      messagesById.set(String(message.id), message);
    }
  }

  return [...messagesById.values(), ...messagesWithoutId].sort((left, right) => {
    if (!left.created_at || !right.created_at) return 0;
    return Date.parse(left.created_at) - Date.parse(right.created_at);
  });
}
