import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from './api';

export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true); setError(null);
    try { setData(await api<T>(path)); } catch (e) { setError(e); } finally { setLoading(false); }
  }, [path]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return { data, error, loading, reload, setData };
}
