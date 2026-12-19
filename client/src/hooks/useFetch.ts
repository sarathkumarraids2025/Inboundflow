import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { useLive } from '../context/LiveContext';

// Loads data and silently refetches whenever the server pushes a change (or polling fires).
export function useFetch<T = any>(url: string | null, initial: T) {
  const { tick } = useLive();
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    if (!url) return Promise.resolve();
    return api.get(url).then((r) => { setData(r.data); setError(''); }).catch((e) => setError(e?.response?.data?.error || e.message)).finally(() => setLoading(false));
  }, [url]);
  useEffect(() => { reload(); }, [reload, tick]);
  return { data, loading, error, reload };
}
