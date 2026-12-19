import { useFetch } from '../hooks/useFetch';
import { Badge, Card, PageHeader, Spinner } from '../components/ui';
import { dt } from '../utils/format';

const tone = (a: string) => (a.includes('REJECTED') || a.includes('ATTEMPT') ? 'red' : a.includes('RECEIPT') ? 'green' : a.includes('GATE') ? 'yellow' : 'blue');
const show = (s: string | null) => { if (!s) return null; try { return Object.entries(JSON.parse(s)).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · '); } catch { return s; } };

export default function Timeline() {
  const { data, loading } = useFetch<any[]>('/audit-logs', []);
  return (
    <>
      <PageHeader title="Activity Timeline" subtitle="Append-only audit trail. Records cannot be changed or removed." />
      <Card className="p-6">{loading ? <Spinner /> : (
        <ol className="relative space-y-5 border-l-2 border-brand-100 pl-6">
          {data.map((e) => (
            <li key={e.id} className="relative">
              <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-500 ring-2 ring-brand-200" />
              <div className="flex flex-wrap items-center gap-2"><Badge tone={tone(e.action)}>{e.action.replace(/_/g, ' ')}</Badge>{e.related_po && <span className="text-sm font-semibold">{e.related_po}</span>}{e.related_material && <span className="text-xs text-slate-400">{e.related_material}</span>}</div>
              <div className="mt-1 text-xs text-slate-500">{e.user_name} ({e.user_role.replace(/_/g, ' ')}) · {dt(e.created_at)}</div>
              {(e.previous_state || e.new_state) && <div className="mt-1 space-y-0.5 text-xs text-slate-600">{e.previous_state && <div><b>Before:</b> {show(e.previous_state)}</div>}{e.new_state && <div><b>After:</b> {show(e.new_state)}</div>}</div>}
            </li>))}
          {!data.length && <p className="text-sm text-slate-400">No activity yet.</p>}
        </ol>)}</Card>
    </>
  );
}
