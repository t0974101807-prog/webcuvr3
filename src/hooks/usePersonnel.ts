import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { fetchApi } from '../utils/api';
import { filterNonAdminPersonnel } from '../utils/personnelFilters';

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
    let active = true;
    const loadPersonnel = async () => {
      try {
        const response = await fetchApi('/api/users/employees');
        if (!response.ok) throw new Error(`Personnel request failed (${response.status})`);
        const data = await response.json();
        if (!active) return;
        const filtered = filterNonAdminPersonnel(Array.isArray(data) ? data : []);
        filtered.sort((a, b) => {
          const nameA = (a.name || a.username || '').toLowerCase();
          const nameB = (b.name || b.username || '').toLowerCase();
          return nameA.localeCompare(nameB, 'vi');
        });
        setPersonnel(filtered);
        setError(null);
      } catch (err) {
        if (active) setError(err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (active) setLoading(false);
      }
    };

    const socket = io();
    socket.on('users_updated', loadPersonnel);
    loadPersonnel();
    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  return { personnel, loading, error };
}
