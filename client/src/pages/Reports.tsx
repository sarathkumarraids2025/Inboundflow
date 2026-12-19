import { useState } from 'react';
import { Download } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Legend } from 'recharts';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Card, DataTable, PageHeader, Spinner } from '../components/ui';
import { download, errMsg, num } from '../utils/format';

const EXPORTS = [['purchase_orders', 'Purchase orders'], ['receipts', 'Receipts'], ['stock_ledger', 'Stock ledger'], ['inventory', 'Inventory'], ['production', 'Production readiness'], ['suppliers', 'Supplier performance']];

export default function Reports() {
  const { user } = useAuth();
  const { data, loading } = useFetch<any>('/analytics/dashboard', null);
  const [error, setError] = useState('');
  const exportCsv = async (type: string) => {
    try { const r = await api.get('/analytics/reports', { params: { type, format: 'csv' }, responseType: 'blob' }); download(r.data, `${type}.csv`); } catch (e) { setError(errMsg(e)); }
  };
  if (loading || !data) return <Spinner />;
  const exports = user?.role === 'supply_chain_manager' || user?.role === 'plant_leader' ? [...EXPORTS, ['audit', 'Audit trail']] : EXPORTS;
  return (
    <>
      <PageHeader title="Reports & Analytics" subtitle="All figures are computed from live database records." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <Card className="mb-4 p-5"><h3 className="mb-3 font-semibold">Export CSV</h3><div className="flex flex-wrap gap-2">{exports.map(([k, l]) => <button key={k} className="btn-ghost" onClick={() => exportCsv(k)}><Download size={15} />{l}</button>)}</div></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5"><h3 className="mb-2 font-semibold">Stock movement (total units, 14 days)</h3>
          <ResponsiveContainer width="100%" height={250}><AreaChart data={data.stock_movement}><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2e9a5b" stopOpacity={0.4} /><stop offset="1" stopColor="#2e9a5b" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Area type="monotone" dataKey="total_stock" stroke="#1f7d48" fill="url(#g)" strokeWidth={2} /></AreaChart></ResponsiveContainer></Card>
        <Card className="p-5"><h3 className="mb-2 font-semibold">Supplier delivery performance (%)</h3>
          <ResponsiveContainer width="100%" height={250}><BarChart data={data.supplier_performance}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="supplier" fontSize={10} tickFormatter={(v) => String(v).split(' ')[0]} /><YAxis fontSize={11} domain={[0, 100]} /><Tooltip /><Legend /><Bar dataKey="on_time_pct" name="On-time arrival" fill="#2e9a5b" radius={[4, 4, 0, 0]} /><Bar dataKey="fill_rate_pct" name="Fill rate" fill="#eab308" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Card>
        <Card className="p-5"><h3 className="mb-2 font-semibold">Stock by material</h3>
          <ResponsiveContainer width="100%" height={250}><BarChart data={data.stock_by_material} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" fontSize={11} /><YAxis type="category" dataKey="name" width={120} fontSize={10} /><Tooltip /><Bar dataKey="stock" fill="#2e9a5b" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></Card>
        <Card><div className="border-b border-slate-100 px-4 py-3 font-semibold">Team performance (recorded actions)</div>
          <DataTable rows={data.team_performance} empty="No activity yet" cols={[{ key: 'name', label: 'Person' }, { key: 'role', label: 'Role', render: (r) => r.role.replace(/_/g, ' ') }, { key: 'actions', label: 'Actions', render: (r) => <b>{num(r.actions)}</b> }]} /></Card>
      </div>
      <Card className="mt-4"><div className="border-b border-slate-100 px-4 py-3 font-semibold">Supplier scorecard</div>
        <DataTable rows={data.supplier_performance.map((s: any, i: number) => ({ ...s, id: i }))} cols={[{ key: 'supplier', label: 'Supplier' }, { key: 'pos', label: 'POs' }, { key: 'on_time_pct', label: 'On-time arrival', render: (r) => (r.on_time_pct === null ? 'No arrivals' : `${r.on_time_pct}%`) }, { key: 'fill_rate_pct', label: 'Fill rate', render: (r) => `${r.fill_rate_pct}%` }]} /></Card>
    </>
  );
}
