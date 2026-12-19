import { useState } from 'react';
import { useFetch } from '../hooks/useFetch';
import { Card, DataTable, PageHeader, Spinner } from '../components/ui';
import { dt, num } from '../utils/format';

export default function StockLedger() {
  const [f, setF] = useState({ material_id: '', po: '', from: '', to: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const inv = useFetch<any[]>('/inventory', []);
  const led = useFetch<any[]>(`/inventory/ledger${qs ? `?${qs}` : ''}`, []);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <PageHeader title="Stock Ledger" subtitle="Permanent record of every stock change. Entries cannot be edited or deleted." />
      <Card className="mb-4"><div className="border-b border-slate-100 px-4 py-3 font-semibold">Current stock by material</div>
        {inv.loading ? <Spinner /> : <DataTable rows={inv.data} cols={[{ key: 'part_number', label: 'Part number', className: 'font-semibold' }, { key: 'name', label: 'Material' },
          { key: 'stock', label: 'Stock on hand', render: (r) => <b className={r.stock ? 'text-brand-700' : 'text-slate-400'}>{num(r.stock)} {r.uom}</b> }, { key: 'on_order', label: 'Still on order', render: (r) => `${num(r.on_order)} ${r.uom}` }, { key: 'transactions', label: 'Ledger entries' }]} />}</Card>
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <select className="input !w-auto" value={f.material_id} onChange={set('material_id')}><option value="">All materials</option>{inv.data.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <input className="input !w-40" placeholder="PO number" value={f.po} onChange={set('po')} />
          <input type="date" className="input !w-auto" value={f.from} onChange={set('from')} title="From" /><input type="date" className="input !w-auto" value={f.to} onChange={set('to')} title="To" />
        </div>
        <DataTable rows={led.data} empty="No ledger transactions match" cols={[{ key: 'txn_id', label: 'Txn', className: 'font-semibold' }, { key: 'material_name', label: 'Material' }, { key: 'po_number', label: 'PO' }, { key: 'receipt_txn', label: 'Receipt' },
          { key: 'previous_stock', label: 'Previous', render: (r) => num(r.previous_stock) }, { key: 'quantity', label: 'Qty', render: (r) => <b className="text-brand-700">+{num(r.quantity)}</b> }, { key: 'updated_stock', label: 'Updated', render: (r) => num(r.updated_stock) },
          { key: 'type', label: 'Type' }, { key: 'created_at', label: 'Time', render: (r) => dt(r.created_at) }, { key: 'performed_by_name', label: 'By' }]} /></Card>
    </>
  );
}
