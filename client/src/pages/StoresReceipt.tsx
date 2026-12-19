import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PackageCheck } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Card, DataTable, Field, PageHeader, Spinner } from '../components/ui';
import { dt, errMsg, num } from '../utils/format';

const n = (label: string) => z.number({ invalid_type_error: `${label} must be a number` }).min(0, `${label} cannot be negative`);
const schema = z.object({ dispatch_id: z.coerce.number().int().positive('Select a shipment awaiting receipt'), physical_qty: n('Physical quantity'), damaged_qty: n('Damaged quantity'), rejected_qty: n('Rejected quantity'),
  receiver_name: z.string().trim().min(1, 'Receiver name is required'), storage_location: z.string().trim().min(1, 'Storage location is required'), remarks: z.string().optional() })
  .refine((v) => v.damaged_qty + v.rejected_qty <= v.physical_qty, { path: ['damaged_qty'], message: 'Damaged + rejected cannot exceed physical quantity' });

export default function StoresReceipt() {
  const { user } = useAuth();
  const canEdit = user?.role === 'gate_stores_staff';
  const disp = useFetch<any[]>('/dispatches', []);
  const rec = useFetch<any[]>('/receipts', []);
  const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { physical_qty: 0, damaged_qty: 0, rejected_qty: 0, receiver_name: user?.name || '' } });
  const awaiting = disp.data.filter((x) => x.status === 'Awaiting Stores Receipt');
  const sel = awaiting.find((x) => x.id === Number(watch('dispatch_id')));
  const accepted = (Number(watch('physical_qty')) || 0) - (Number(watch('damaged_qty')) || 0) - (Number(watch('rejected_qty')) || 0);
  const submit = handleSubmit(async (v) => {
    setError(''); setMsg('');
    try {
      const r = (await api.post('/receipts', v)).data;
      setMsg(`${r.receipt.txn_id} confirmed: +${num(r.receipt.accepted_qty)} added to stock (now ${num(r.stock_after)}). PO is ${r.po_status}; outstanding balance ${num(r.outstanding_after)}.`);
      reset({ physical_qty: 0, damaged_qty: 0, rejected_qty: 0, receiver_name: user?.name || '' } as any); rec.reload(); disp.reload();
    } catch (e) { setError(errMsg(e)); }
  });
  return (
    <>
      <PageHeader title="Stores Receipt" subtitle="Verify physical quantities. Only accepted units increase stock." />
      {msg && <div className="mb-4"><Alert tone="green">{msg}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        {canEdit ? <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><PackageCheck size={18} className="text-brand-600" />Confirm receipt</h3>
          <form onSubmit={submit} className="space-y-3">
            {error && <Alert>{error}</Alert>}
            <Field label="Shipment at gate (PO / lot)" error={errors.dispatch_id?.message}><select className="input" {...register('dispatch_id')}><option value="">Select…</option>{awaiting.map((x) => <option key={x.id} value={x.id}>{x.po_number} · {x.lot_number}</option>)}</select></Field>
            {sel && <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Part {sel.part_number} · {sel.material_name}<br />Expected (dispatched) quantity: <b>{num(sel.quantity)} {sel.uom}</b></div>}
            <Field label="Physical received quantity" error={errors.physical_qty?.message}><input type="number" step="any" className="input" {...register('physical_qty', { valueAsNumber: true })} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Damaged" error={errors.damaged_qty?.message}><input type="number" step="any" className="input" {...register('damaged_qty', { valueAsNumber: true })} /></Field>
              <Field label="Rejected" error={errors.rejected_qty?.message}><input type="number" step="any" className="input" {...register('rejected_qty', { valueAsNumber: true })} /></Field></div>
            <div className={`rounded-lg px-3 py-2 text-sm font-semibold ${accepted < 0 ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-800'}`}>Accepted quantity (adds to stock): {num(accepted)}</div>
            <Field label="Receiver name" error={errors.receiver_name?.message}><input className="input" {...register('receiver_name')} /></Field>
            <Field label="Storage location" error={errors.storage_location?.message}><input className="input" placeholder="Rack A-01" {...register('storage_location')} /></Field>
            <Field label="Remarks / discrepancies"><textarea rows={2} className="input" {...register('remarks')} /></Field>
            <button className="btn-primary w-full" disabled={isSubmitting || !awaiting.length}>{isSubmitting ? 'Confirming…' : 'Confirm receipt'}</button>
            {!awaiting.length && <p className="text-center text-xs text-slate-400">No shipments are waiting at the gate.</p>}
          </form></Card> : <Card className="p-5 text-sm text-slate-500">Only Gate &amp; Stores staff can confirm receipts. You can review the history here.</Card>}
        <Card className="lg:col-span-2"><div className="border-b border-slate-100 px-4 py-3 font-semibold">Receipt history</div>
          {rec.loading ? <Spinner /> : <DataTable rows={rec.data} empty="No receipts confirmed yet" cols={[
            { key: 'txn_id', label: 'Txn ID', className: 'font-semibold' }, { key: 'po_number', label: 'PO' }, { key: 'part_number', label: 'Part' }, { key: 'expected_qty', label: 'Expected', render: (r) => num(r.expected_qty) },
            { key: 'physical_qty', label: 'Physical', render: (r) => num(r.physical_qty) }, { key: 'damaged_qty', label: 'Dmg', render: (r) => num(r.damaged_qty) }, { key: 'rejected_qty', label: 'Rej', render: (r) => num(r.rejected_qty) },
            { key: 'accepted_qty', label: 'Accepted', render: (r) => <b className="text-brand-700">{num(r.accepted_qty)}</b> }, { key: 'storage_location', label: 'Location' }, { key: 'confirmed_by', label: 'By' }, { key: 'received_at', label: 'When', render: (r) => dt(r.received_at) }]} />}</Card>
      </div>
    </>
  );
}
