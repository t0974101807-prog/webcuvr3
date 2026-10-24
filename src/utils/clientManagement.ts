export type ClientCaseStats = {
  totalCases: number;
  activeCases: number;
};

type RegisteredClient = {
  id: string | number;
  name: string;
  phone?: string | number | null;
  username?: string | number | null;
};

export function buildClientRows<T extends RegisteredClient>(
  registeredClients: readonly T[],
  statsByName: Readonly<Record<string, ClientCaseStats>>,
  searchTerm: string
): Array<T & { isApiAdded: true; stats: ClientCaseStats }> {
  const query = searchTerm.trim().toLowerCase();

  return registeredClients
    .map(client => ({
      ...client,
      isApiAdded: true as const,
      stats: statsByName[client.name] || { totalCases: 0, activeCases: 0 }
    }))
    .filter(client =>
      client.name.toLowerCase().includes(query) ||
      String(client.phone ?? client.username ?? "").toLowerCase().includes(query)
    )
    .sort((a, b) => b.stats.totalCases - a.stats.totalCases);
}
