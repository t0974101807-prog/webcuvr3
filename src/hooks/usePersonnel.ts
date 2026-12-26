import { useState, useEffect } from 'react';
import { io } from '../utils/socket-client';
import { filterNonAdminPersonnel } from '../utils/personnelFilters';
import { fetchApi } from '../utils/api';

export interface UserPersonnel {
  id: string | number;
  name?: string;
  username?: string;
  email?: string;
  role?: string;
  title?: string;
  [key: string]: any;
}

export function usePersonnel() {
  const [personnel, setPersonnel] = useState<UserPersonnel[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadPersonnel = async () => {
      try {
        const response = await fetchApi('/api/users/employees');
        if (!response.ok) {
          throw new Error(`Personnel request failed with status ${response.status}`);
        }
        const data: unknown = await response.json();
        if (!Array.isArray(data)) {
          throw new Error('Personnel API returned an invalid response');
        }
        const filtered = filterNonAdminPersonnel(data);
        filtered.sort((a, b) => {
          const nameA = (a.name || a.username || '').toLowerCase();
          const nameB = (b.name || b.username || '').toLowerCase();
          return nameA.localeCompare(nameB, 'vi');
        });
        if (isMounted) setPersonnel(filtered);
        if (isMounted) setError(null);
      } catch (err) {
        console.error('Error fetching personnel:', err);
        if (isMounted) setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const socket = io();
    socket.on('users_updated', loadPersonnel);
    void loadPersonnel();
    return () => {
      isMounted = false;
      socket.disconnect();
    };
  }, []);

  return { personnel, loading, error };
}
