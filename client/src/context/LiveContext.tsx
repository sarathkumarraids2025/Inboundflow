import { createContext, useContext, useEffect, useRef, useState, ReactNode, useCallback } from 'react';
import api from '../services/api';
import { connectSocket } from '../services/socket';
import { useAuth } from './AuthContext';
import { Notice } from '../types';

interface Ctx { tick: number; connected: boolean; notices: Notice[]; unread: number; toast: Notice | null; markRead: (id: number) => void; clearToast: () => void }
const LiveCtx = createContext<Ctx>(null as any);
export const useLive = () => useContext(LiveCtx);

export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [tick, setTick] = useState(0);
  const [connected, setConnected] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [toast, setToast] = useState<Notice | null>(null);
  const timer = useRef<any>(null);

  const load = useCallback(() => api.get('/notifications').then((r) => setNotices(r.data)).catch(() => {}), []);

  useEffect(() => {
    if (!user) return;
    load();
    const s = connectSocket();
    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));
    s.on('connect_error', () => setConnected(false));
    s.on('refresh', () => { setTick((t) => t + 1); });
    s.on('notification', (n: Notice) => {
      if (n.category === 'event') setNotices((p) => [n, ...p.filter((x) => x.id !== n.id)].slice(0, 100));
      setToast(n);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setToast(null), 5000);
    });
    return () => { s.close(); };
  }, [user, load]);

  // Polling fallback when the socket is down.
  useEffect(() => {
    if (!user || connected) return;
    const id = setInterval(() => { setTick((t) => t + 1); load(); }, 10000);
    return () => clearInterval(id);
  }, [user, connected, load]);

  const markRead = (id: number) => {
    setNotices((p) => p.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    api.put(`/notifications/${id}/read`).catch(() => {});
  };
  return (
    <LiveCtx.Provider value={{ tick, connected, notices, unread: notices.filter((n) => !n.is_read).length, toast, markRead, clearToast: () => setToast(null) }}>
      {children}
    </LiveCtx.Provider>
  );
}
