import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useLive } from '../context/LiveContext';
import { Alert, Card, DataTable, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { dt, errMsg } from '../utils/format';

const label = (t: string) => t.split('_').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ');
export default function Alerts() {
  const { data, loading, reload } = useFetch<any[]>('/alerts', []);
  const { notices, markRead } = useLive();
  const [tab, setTab] = useState<'open' | 'resolved'>('open'); const [error, setError] = useState('');
  const resolve = async (id: number) => { try { await api.put(`/alerts/${id}/resolve`); reload(); } catch (e) { setError(errMsg(e)); } };
  const rows = data.filter((a) => a.status === tab);
  return (
    <>
      <PageHeader title="Alerts & Notifications" subtitle="Delays, shortages and rejected receipts, with live activity feed." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex gap-1 border-b border-slate-100 p-2">{(['open', 'resolved'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={`rounded-lg px-4 py-1.5 text-sm font-semibold capitalize ${tab === t ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{t} ({data.filter((a) => a.status === t).length})</button>)}</div>
          {loading ? <Spinner /> : <DataTable rows={rows} empty={`No ${tab} alerts`} cols={[{ key: 'severity', label: 'Severity', render: (r) => <StatusBadge status={r.severity} /> }, { key: 'type', label: 'Type', render: (r) => label(r.type) },
            { key: 'message', label: 'Description', className: 'min-w-[260px]' }, { key: 'related_po', label: 'PO' }, { key: 'created_at', label: 'Raised', render: (r) => dt(r.created_at) },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> }, { key: 'act', label: '', render: (r) => r.status === 'open' && <button className="btn-ghost !py-1 !text-xs" onClick={() => resolve(r.id)}><CheckCheck size={14} />Resolve</button> }]} />}
        </Card>
        <Card><div className="border-b border-slate-100 px-4 py-3 font-semibold">Live activity</div>
          <div className="max-h-[520px] divide-y overflow-y-auto">{notices.map((n) => <button key={n.id} onClick={() => markRead(n.id)} className={`flex w-full gap-2 px-4 py-3 text-left text-sm hover:bg-slate-50 ${n.is_read ? 'opacity-60' : ''}`}><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.severity === 'success' ? 'bg-brand-500' : n.severity === 'warning' ? 'bg-sun-500' : n.severity === 'critical' ? 'bg-red-500' : 'bg-sky-500'}`} /><span>{n.message}<span className="block text-xs text-slate-400">{dt(n.created_at)}</span></span></button>)}
            {!notices.length && <p className="p-8 text-center text-sm text-slate-400">No notifications</p>}</div></Card>
      </div>
    </>
  );
}
