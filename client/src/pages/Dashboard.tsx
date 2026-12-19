import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ClipboardList,
  DoorOpen,
  Factory,
  Hourglass,
  PackageCheck,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Card, Spinner, Stat, StatusBadge } from '../components/ui';
import { ROLE_LABEL } from '../types';
import { dt, num } from '../utils/format';

export const COLORS = ['#2e9a5b', '#eab308', '#4fb577', '#f59e0b', '#1a6439', '#94a3b8', '#ef4444'];
const READY_COLORS: Record<string, string> = { READY: '#2e9a5b', 'PARTIALLY READY': '#eab308', 'NOT READY': '#ef4444' };

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading } = useFetch<any>('/analytics/dashboard', null);
  const alerts = useFetch<any[]>('/alerts', []);
  if (loading || !data) return <Spinner />;
  const s = data.stats;

  const pipeline = [
    { label: 'Purchase Orders', count: s.total_pos, to: '/purchase-orders', icon: ClipboardList, tone: 'text-brand-700 bg-brand-100' },
    { label: 'In Transit', count: s.in_transit, to: '/dispatches', icon: Truck, tone: 'text-sky-700 bg-sky-100' },
    { label: 'At Gate', count: s.pending_receipts, to: '/gate-arrival', icon: DoorOpen, tone: 'text-yellow-800 bg-sun-100' },
    { label: 'Accepted Receipts', count: s.accepted_receipts, to: '/stores-receipt', icon: PackageCheck, tone: 'text-brand-700 bg-brand-100' },
    { label: 'Production Ready', count: `${s.production_ready}/${s.production_orders}`, to: '/production', icon: Factory, tone: 'text-brand-800 bg-brand-200' },
  ];

  const openAlerts = alerts.data.filter((a) => a.status === 'open');
  const readinessData = data.readiness_distribution.filter((r: any) => r.value > 0);

  return (
    <>
      <div
        className="relative mb-6 overflow-hidden rounded-2xl p-6 text-white shadow-card sm:p-7"
        style={{
          backgroundImage:
            "linear-gradient(105deg, rgba(19,65,40,0.93) 0%, rgba(31,125,72,0.82) 55%, rgba(31,125,72,0.45) 100%), url('/images/warehouse-docks.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sun-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-sun-200 ring-1 ring-sun-400/40">
              {user ? ROLE_LABEL[user.role] : ''}
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {user?.name.split(' ')[0]}
            </h1>
            <p className="mt-1 max-w-xl text-sm text-brand-100">
              Real-time overview of inbound shipments, verified stores stock, and assembly line readiness.
            </p>
          </div>
          <Link
            to="/alerts"
            className="inline-flex items-center gap-2 rounded-lg bg-white/95 px-4 py-2 text-xs font-semibold text-brand-800 shadow-sm transition hover:bg-sun-50"
          >
            <AlertTriangle size={14} className={s.open_alerts ? 'text-yellow-600' : 'text-brand-600'} />
            {s.open_alerts} open {s.open_alerts === 1 ? 'alert' : 'alerts'}
          </Link>
        </div>
      </div>

      <Card className="mb-6 p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Live Inbound Material Pipeline</h2>
          <span className="text-[11px] text-slate-400">Gate arrival never changes stock</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {pipeline.map((step, i) => (
            <Link
              key={step.label}
              to={step.to}
              className="group relative flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-brand-200 hover:bg-brand-50/60"
            >
              <span className={`rounded-lg p-2 ${step.tone}`}>
                <step.icon size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-lg font-bold leading-tight text-slate-900">{step.count}</div>
                <div className="truncate text-[11px] font-medium text-slate-500">{step.label}</div>
              </div>
              {i < pipeline.length - 1 && (
                <ArrowRight
                  size={14}
                  className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden -translate-y-1/2 text-slate-300 lg:block"
                />
              )}
            </Link>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Purchase orders" value={s.total_pos} icon={<ClipboardList size={18} />} />
        <Stat label="Dispatched qty" value={num(s.total_dispatched_qty)} icon={<Truck size={18} />} hint={`${s.in_transit} in transit`} />
        <Stat label="Gate arrivals" value={s.gate_arrivals} icon={<DoorOpen size={18} />} />
        <Stat label="Accepted receipts" value={s.accepted_receipts} icon={<PackageCheck size={18} />} />
        <Stat label="Current inventory" value={num(s.current_inventory)} icon={<Boxes size={18} />} hint="units across materials" />
        <Stat label="Pending receipts" value={s.pending_receipts} icon={<Hourglass size={18} />} tone="yellow" hint="at gate, not yet in stores" />
        <Stat label="Delayed shipments" value={s.delayed_shipments} icon={<AlertTriangle size={18} />} tone={s.delayed_shipments ? 'red' : 'green'} />
        <Stat label="Production ready" value={`${s.production_ready}/${s.production_orders}`} icon={<Factory size={18} />} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="mb-2 font-semibold text-slate-900">PO status distribution</h3>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={data.po_status} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                {data.po_status.map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-2 font-semibold text-slate-900">Material receipt trend (14 days)</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.receipt_trend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" fontSize={11} />
              <YAxis fontSize={11} />
              <Tooltip />
              <Legend />
              <Bar dataKey="accepted" name="Accepted" fill="#2e9a5b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="rejected" name="Damaged / Rejected" fill="#eab308" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="mb-2 font-semibold text-slate-900">Production readiness</h3>
          {readinessData.length ? (
            <ResponsiveContainer width="100%" height={210}>
              <PieChart>
                <Pie data={readinessData} dataKey="value" nameKey="name" outerRadius={78}>
                  {readinessData.map((r: any) => (
                    <Cell key={r.name} fill={READY_COLORS[r.name]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="py-16 text-center text-sm text-slate-400">No production orders yet.</p>
          )}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">
              Open alerts <span className="text-slate-400">({s.open_alerts})</span>
            </h3>
            <Link to="/alerts" className="text-xs font-semibold text-brand-700 hover:underline">
              View all alerts →
            </Link>
          </div>
          <div className="space-y-2">
            {openAlerts.slice(0, 5).map((a) => (
              <div key={a.id} className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm ring-1 ring-slate-100">
                <StatusBadge status={a.severity} />
                <div className="flex-1">
                  <div className="text-slate-800">{a.message}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{dt(a.created_at)}</div>
                </div>
              </div>
            ))}
            {!openAlerts.length && (
              <p className="py-8 text-center text-sm text-slate-400">No open alerts. Everything is on track.</p>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
