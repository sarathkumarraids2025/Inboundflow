import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Search } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Card, DataTable, Field, Modal, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { d, dt, errMsg, num } from '../utils/format';

const schema = z.object({
  supplier_name: z.string().trim().min(1, 'Supplier is required'), material_name: z.string().trim().min(1, 'Material name is required'), part_number: z.string().trim().min(1, 'Part number is required'),
  quantity: z.number({ invalid_type_error: 'Enter a quantity' }).positive('Quantity must be greater than 0'), uom: z.enum(['pcs', 'kg', 'm', 'L', 'box', 'ton']),
  destination_store: z.string().trim().min(1, 'Destination store is required'), expected_delivery: z.string().min(1, 'Expected delivery is required'),
});
const STATUSES = ['Created', 'Dispatched', 'Partially Received', 'Fully Received', 'Completed', 'Cancelled'];

export default function PurchaseOrders() {
  const { user } = useAuth();
  const canEdit = user?.role === 'supply_chain_manager';
  const { data, loading, reload } = useFetch<any[]>('/purchase-orders', []);
  const sup = useFetch<any[]>('/suppliers', []);
  const mats = useFetch<any[]>('/materials', []);
  const [q, setQ] = useState(''); const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false); const [detail, setDetail] = useState<any>(null);
  const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { uom: 'pcs' as const, quantity: undefined as any } });

  const pickPart = (partVal: string) => {
    const match = mats.data.find((m) => m.part_number.toLowerCase() === partVal.trim().toLowerCase());
    if (match) {
      setValue('material_name', match.name);
      setValue('uom', match.uom);
    }
  };

  const rows = data.filter((p) => (!status || p.status === status) && (!q || `${p.po_number} ${p.supplier_name} ${p.material_name} ${p.part_number}`.toLowerCase().includes(q.toLowerCase())));
  const submit = handleSubmit(async (v) => {
    setError('');
    try { const r = await api.post('/purchase-orders', v); setMsg(`${r.data.po_number} created successfully.`); setOpen(false); reset(); reload(); } catch (e) { setError(errMsg(e)); }
  });
  const openDetail = async (id: number) => setDetail((await api.get(`/purchase-orders/${id}`)).data);
  const setPoStatus = async (st: string) => {
    try { await api.put(`/purchase-orders/${detail.id}`, { status: st }); setMsg(`${detail.po_number} marked ${st}.`); setDetail(null); reload(); } catch (e) { setError(errMsg(e)); }
  };

  return (
    <>
      <PageHeader title="Purchase Orders" subtitle="Create, search and manage inbound purchase orders.">
        {canEdit && <button className="btn-primary" onClick={() => { setError(''); setOpen(true); }}><Plus size={16} />New PO</button>}
      </PageHeader>
      {msg && <div className="mb-4"><Alert tone="green">{msg}</Alert></div>}
      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <div className="relative min-w-[220px] flex-1"><Search size={16} className="absolute left-3 top-2.5 text-slate-400" /><input className="input pl-9" placeholder="Search PO, supplier, material…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        {loading ? <Spinner /> : <DataTable rows={rows} empty="No purchase orders match your filters" cols={[
          { key: 'po_number', label: 'PO ID', render: (r) => <button className="font-semibold text-brand-700 hover:underline" onClick={() => openDetail(r.id)}>{r.po_number}</button> },
          { key: 'supplier_name', label: 'Supplier' }, { key: 'material_name', label: 'Material', render: (r) => <div>{r.material_name}<div className="text-xs text-slate-400">{r.part_number}</div></div> },
          { key: 'quantity', label: 'Ordered', render: (r) => `${num(r.quantity)} ${r.uom}` }, { key: 'received_qty', label: 'Received', render: (r) => `${num(r.received_qty)} ${r.uom}` },
          { key: 'destination_store', label: 'Store' }, { key: 'expected_delivery', label: 'Expected', render: (r) => d(r.expected_delivery) },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]} />}
      </Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Create purchase order" wide>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {error && <div className="sm:col-span-2"><Alert>{error}</Alert></div>}
          <Field label="Supplier" error={errors.supplier_name?.message}><input list="suppliers" className="input" {...register('supplier_name')} /><datalist id="suppliers">{sup.data.map((s) => <option key={s.id} value={s.name} />)}</datalist></Field>
          <Field label="Destination store" error={errors.destination_store?.message}><input className="input" placeholder="Main Store" {...register('destination_store')} /></Field>
          <Field label="Material / part name" error={errors.material_name?.message}><input className="input" {...register('material_name')} /></Field>
          <Field label="Part number" error={errors.part_number?.message} hint="Select an existing part to autofill name & unit"><input list="parts" className="input" placeholder="MAT-XXX-000" {...register('part_number', { onChange: (e) => pickPart(e.target.value) })} /><datalist id="parts">{mats.data.map((m) => <option key={m.id} value={m.part_number}>{m.name} ({m.uom})</option>)}</datalist></Field>
          <Field label="Quantity" error={errors.quantity?.message}><input type="number" step="any" className="input" {...register('quantity', { valueAsNumber: true })} /></Field>
          <Field label="Unit of measurement"><select className="input" {...register('uom')}>{['pcs', 'kg', 'm', 'L', 'box', 'ton'].map((u) => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Expected delivery date" error={errors.expected_delivery?.message}><input type="date" className="input" {...register('expected_delivery')} /></Field>
          <div className="flex items-end justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={isSubmitting}>{isSubmitting ? 'Creating…' : 'Create PO'}</button></div>
        </form>
      </Modal>
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? `${detail.po_number} · ${detail.material_name}` : ''} wide>
        {detail && <div className="space-y-4 text-sm">
          {error && <Alert>{error}</Alert>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Supplier', detail.supplier_name], ['Ordered', `${num(detail.quantity)} ${detail.uom}`], ['Accepted so far', num(detail.received_qty)], ['Outstanding', num(detail.outstanding_qty)], ['Store', detail.destination_store], ['Expected', d(detail.expected_delivery)], ['Created', dt(detail.created_at)], ['Status', <StatusBadge status={detail.status} />]].map(([k, v], i) => <div key={i}><div className="text-xs text-slate-400">{k}</div><div className="font-medium">{v}</div></div>)}</div>
          <div><h4 className="mb-1 font-semibold">Dispatches</h4><DataTable rows={detail.dispatches} empty="No dispatches yet" cols={[{ key: 'dispatch_number', label: 'ID' }, { key: 'lot_number', label: 'Lot' }, { key: 'quantity', label: 'Qty', render: (r) => num(r.quantity) }, { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> }]} /></div>
          <div><h4 className="mb-1 font-semibold">Receipts</h4><DataTable rows={detail.receipts} empty="No receipts yet" cols={[{ key: 'txn_id', label: 'Txn' }, { key: 'physical_qty', label: 'Physical', render: (r) => num(r.physical_qty) }, { key: 'accepted_qty', label: 'Accepted', render: (r) => num(r.accepted_qty) }, { key: 'received_at', label: 'When', render: (r) => dt(r.received_at) }]} /></div>
          {canEdit && <div className="flex justify-end gap-2">
            {detail.status === 'Created' && <button className="btn-danger" onClick={() => setPoStatus('Cancelled')}>Cancel PO</button>}
            {detail.status === 'Fully Received' && <button className="btn-primary" onClick={() => setPoStatus('Completed')}>Mark completed</button>}
          </div>}
        </div>}
      </Modal>
    </>
  );
}
