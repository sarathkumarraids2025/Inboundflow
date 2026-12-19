import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Card, DataTable, Field, Modal, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { dt, errMsg, localInput, num, toIso } from '../utils/format';

const schema = z.object({
  po_id: z.coerce.number().int().positive('Select a purchase order'), carrier: z.string().trim().min(1, 'Carrier is required'), vehicle_number: z.string().trim().min(1, 'Vehicle number is required'),
  lot_number: z.string().trim().min(1, 'Lot number is required'), quantity: z.number({ invalid_type_error: 'Enter a quantity' }).positive('Quantity must be greater than 0'),
  dispatched_at: z.string().min(1, 'Required'), expected_arrival: z.string().min(1, 'Required'),
});

export default function Dispatches() {
  const { user } = useAuth();
  const canEdit = user?.role === 'supply_chain_manager';
  const { data, loading, reload } = useFetch<any[]>('/dispatches', []);
  const pos = useFetch<any[]>('/purchase-orders', []);
  const [open, setOpen] = useState(false); const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { dispatched_at: localInput(), expected_arrival: localInput(24), quantity: undefined as any } });
  const eligible = pos.data.filter((p) => ['Created', 'Dispatched', 'Partially Received'].includes(p.status) && p.outstanding_qty - p.in_flight_qty > 0);
  const sel = eligible.find((p) => p.id === Number(watch('po_id')));
  const submit = handleSubmit(async (v) => {
    setError('');
    try { const r = await api.post('/dispatches', { ...v, dispatched_at: toIso(v.dispatched_at), expected_arrival: toIso(v.expected_arrival) }); setMsg(`${r.data.dispatch_number} registered for ${r.data.po_number}.`); setOpen(false); reset(); reload(); pos.reload(); } catch (e) { setError(errMsg(e)); }
  });
  return (
    <>
      <PageHeader title="Dispatch Management" subtitle="Register supplier shipments against purchase orders.">
        {canEdit && <button className="btn-primary" onClick={() => { setError(''); setOpen(true); }}><Plus size={16} />New dispatch</button>}
      </PageHeader>
      {msg && <div className="mb-4"><Alert tone="green">{msg}</Alert></div>}
      <Card>{loading ? <Spinner /> : <DataTable rows={data} empty="No dispatches registered" cols={[
        { key: 'dispatch_number', label: 'Dispatch', className: 'font-semibold' }, { key: 'po_number', label: 'PO' }, { key: 'material_name', label: 'Material' },
        { key: 'carrier', label: 'Carrier', render: (r) => <div>{r.carrier}<div className="text-xs text-slate-400">{r.vehicle_number}</div></div> }, { key: 'lot_number', label: 'Lot' },
        { key: 'quantity', label: 'Qty', render: (r) => `${num(r.quantity)} ${r.uom}` }, { key: 'dispatched_at', label: 'Dispatched', render: (r) => dt(r.dispatched_at) },
        { key: 'expected_arrival', label: 'ETA', render: (r) => dt(r.expected_arrival) }, { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
      ]} />}</Card>
      <Modal open={open} onClose={() => setOpen(false)} title="Register dispatch" wide>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {error && <div className="sm:col-span-2"><Alert>{error}</Alert></div>}
          <div className="sm:col-span-2"><Field label="Purchase order" error={errors.po_id?.message} hint={sel ? `Dispatchable balance: ${num(sel.outstanding_qty - sel.in_flight_qty)} ${sel.uom}` : undefined}>
            <select className="input" {...register('po_id')}><option value="">Select PO…</option>{eligible.map((p) => <option key={p.id} value={p.id}>{p.po_number} · {p.material_name} · {p.supplier_name}</option>)}</select></Field></div>
          <Field label="Carrier" error={errors.carrier?.message}><input className="input" {...register('carrier')} /></Field>
          <Field label="Vehicle number" error={errors.vehicle_number?.message}><input className="input" placeholder="TN09AB1234" {...register('vehicle_number')} /></Field>
          <Field label="Material lot number" error={errors.lot_number?.message}><input className="input" {...register('lot_number')} /></Field>
          <Field label="Dispatch quantity" error={errors.quantity?.message}><input type="number" step="any" className="input" {...register('quantity', { valueAsNumber: true })} /></Field>
          <Field label="Dispatch date & time" error={errors.dispatched_at?.message}><input type="datetime-local" className="input" {...register('dispatched_at')} /></Field>
          <Field label="Expected arrival" error={errors.expected_arrival?.message}><input type="datetime-local" className="input" {...register('expected_arrival')} /></Field>
          <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={isSubmitting}>Register dispatch</button></div>
        </form>
      </Modal>
    </>
  );
}
