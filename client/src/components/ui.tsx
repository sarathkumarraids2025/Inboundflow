import { ReactNode, useEffect } from 'react';
import { X, Inbox } from 'lucide-react';

export function FactoryArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 800 300" className={className} preserveAspectRatio="xMidYMax slice" aria-hidden>
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fef9c3" stopOpacity=".7" /><stop offset="1" stopColor="#dcfce7" stopOpacity="0" /></linearGradient></defs>
      <rect width="800" height="300" fill="url(#sky)" />
      <circle cx="660" cy="70" r="38" fill="#fde68a" opacity=".8" />
      <g fill="#1f7d48" opacity=".16"><rect x="40" y="150" width="140" height="150" /><rect x="60" y="100" width="22" height="50" /><rect x="110" y="80" width="22" height="70" /><path d="M180 300V170l60-30v30l60-30v30l60-30v160z" /><rect x="380" y="130" width="170" height="170" /><rect x="560" y="170" width="200" height="130" /><rect x="610" y="90" width="26" height="80" /></g>
      <g fill="#1f7d48" opacity=".28"><rect x="0" y="262" width="800" height="38" /><rect x="400" y="190" width="30" height="40" fill="#facc15" opacity=".6" /><rect x="450" y="190" width="30" height="40" fill="#facc15" opacity=".6" /><rect x="500" y="190" width="30" height="40" fill="#facc15" opacity=".6" /></g>
    </svg>
  );
}

export const Logo = ({ light = false }: { light?: boolean }) => (
  <div className="flex items-center gap-2.5">
    <svg width="36" height="36" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#1f7d48" /><path d="M20 66V42l20 11V42l20 11V30h20v36z" fill="#facc15" /><rect x="18" y="70" width="64" height="6" rx="3" fill="#fff" opacity=".9" /></svg>
    <div className="leading-tight"><div className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-brand-800'}`}>InboundFlow</div><div className={`text-[10px] font-medium uppercase tracking-widest ${light ? 'text-brand-100' : 'text-slate-500'}`}>Material tracking</div></div>
  </div>
);

export const PageHeader = ({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

const TONES: Record<string, string> = {
  green: 'bg-brand-100 text-brand-800 ring-brand-200', yellow: 'bg-sun-100 text-yellow-800 ring-sun-200', red: 'bg-red-100 text-red-700 ring-red-200',
  gray: 'bg-slate-100 text-slate-600 ring-slate-200', blue: 'bg-sky-100 text-sky-700 ring-sky-200',
};
export const Badge = ({ tone = 'gray', children }: { tone?: string; children: ReactNode }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[tone]}`}>{children}</span>
);
const STATUS_TONE: Record<string, string> = {
  Created: 'gray', Dispatched: 'blue', 'Partially Received': 'yellow', 'Fully Received': 'green', Completed: 'green', Cancelled: 'red',
  'In Transit': 'blue', 'Awaiting Stores Receipt': 'yellow', Received: 'green', READY: 'green', 'PARTIALLY READY': 'yellow', 'NOT READY': 'red',
  open: 'red', resolved: 'green', critical: 'red', warning: 'yellow', info: 'blue', success: 'green',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] || 'gray'}>{status}</Badge>;

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`card ${className}`}>{children}</div>;

export const Stat = ({ label, value, icon, tone = 'green', hint }: { label: string; value: ReactNode; icon: ReactNode; tone?: 'green' | 'yellow' | 'red'; hint?: string }) => {
  const c = { green: 'bg-brand-100 text-brand-700', yellow: 'bg-sun-100 text-yellow-700', red: 'bg-red-100 text-red-600' }[tone];
  return (
    <Card className="p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="flex items-center justify-between"><span className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</span><span className={`rounded-lg p-2 ${c}`}>{icon}</span></div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>{hint && <div className="mt-0.5 text-xs text-slate-400">{hint}</div>}
    </Card>
  );
};

export function DataTable({ cols, rows, empty = 'No records yet' }: { cols: { key: string; label: string; render?: (r: any) => ReactNode; className?: string }[]; rows: any[]; empty?: string }) {
  if (!rows.length) return <div className="flex flex-col items-center gap-2 py-14 text-slate-400"><Inbox size={30} /><span className="text-sm">{empty}</span></div>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-100">
        <thead className="bg-slate-50/70"><tr>{cols.map((c) => <th key={c.key} className="th">{c.label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r, i) => <tr key={r.id ?? i} className="transition hover:bg-brand-50/40">{cols.map((c) => <td key={c.key} className={`td ${c.className || ''}`}>{c.render ? c.render(r) : r[c.key] ?? '–'}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); if (open) window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className={`card my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-xl'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-lg font-semibold">{title}</h2><button onClick={onClose} className="rounded-md p-1 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export const Field = ({ label, error, children, hint }: { label: string; error?: any; children: ReactNode; hint?: string }) => (
  <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>{children}
    {hint && !error && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}{error && <span className="mt-1 block text-xs font-medium text-red-600">{String(error)}</span>}</label>
);

export const Alert = ({ tone = 'red', children }: { tone?: 'red' | 'green' | 'yellow'; children: ReactNode }) => {
  const c = { red: 'border-red-200 bg-red-50 text-red-700', green: 'border-brand-200 bg-brand-50 text-brand-800', yellow: 'border-sun-200 bg-sun-50 text-yellow-800' }[tone];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
};

export const Spinner = () => <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" /></div>;
export const Pct = ({ v }: { v: number }) => (
  <div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${v >= 100 ? 'bg-brand-500' : v > 0 ? 'bg-sun-500' : 'bg-red-400'}`} style={{ width: `${Math.min(100, v)}%` }} /></div><span className="text-xs font-semibold">{v}%</span></div>
);
