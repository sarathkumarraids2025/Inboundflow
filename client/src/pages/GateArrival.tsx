import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { DoorOpen, Info } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Badge, Card, DataTable, Field, PageHeader, Spinner } from '../components/ui';
import { dt, errMsg, localInput, num, toIso } from '../utils/format';

const schema = z.object({ dispatch_id: z.coerce.number().int().positive('Select a dispatched PO'), vehicle_number: z.string().trim().min(1, 'Vehicle number is required'),
  arrived_at: z.string().min(1, 'Arrival time is required'), dock_number: z.string().trim().min(1, 'Dock number is required'), carrier: z.string().trim().min(1, 'Carrier is required'), remarks: z.string().optional() });

export default function GateArrival() {
  const { user } = useAuth();
  const canEdit = user?.role === 'gate_stores_staff';
  const disp = useFetch<any[]>('/dispatches', []);
  const pos = useFetch<any[]>('/purchase-orders', []);
  const gate = useFetch<any[]>('/gate-arrivals', []);
  const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const { register, handleSubmit, reset, setValue, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { arrived_at: localInput() } });
  const transit = disp.data.filter((x) => x.status === 'In Transit');
  const awaitingDispatch = pos.data.filter((p) => p.status === 'Created');
  const pick = (id: string) => { const x = transit.find((t) => t.id === Number(id)); if (x) { setValue('vehicle_number', x.vehicle_number); setValue('carrier', x.carrier); } };
  const submit = handleSubmit(async (v) => {
    setError(''); setMsg('');
    try { await api.post('/gate-arrivals', { ...v, arrived_at: toIso(v.arrived_at) }); setMsg('Gate arrival recorded. Stock is unchanged until stores confirms the receipt.'); reset({ arrived_at: localInput() } as any); gate.reload(); disp.reload(); } catch (e) { setError(errMsg(e)); }
  });
  const stage = (x: any) => x.status === 'In Transit' ? <Badge tone="blue">In Transit</Badge> : x.status === 'Awaiting Stores Receipt' ? <Badge tone="yellow">Arrived at Gate · Awaiting Stores Receipt</Badge> : <Badge tone="green">Received in Stores</Badge>;
  return (
    <>
      <PageHeader title="Gate Arrival" subtitle="Record trucks at the factory gate. This never changes inventory." />
      <div className="mb-4 flex items-start gap-2 rounded-lg border border-sun-200 bg-sun-50 p-3 text-sm text-yellow-800"><Info size={18} className="mt-0.5 shrink-0" />Gate arrival only logs the event. Stock increases only when Stores confirms accepted quantities.</div>
      {msg && <div className="mb-4"><Alert tone="green">{msg}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        {canEdit && <Card className="p-5 lg:col-span-1">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><DoorOpen size={18} className="text-brand-600" />Record truck arrival</h3>
          <form onSubmit={submit} className="space-y-3">
            {error && <Alert>{error}</Alert>}
            <Field label="Dispatched PO" error={errors.dispatch_id?.message}><select className="input" {...register('dispatch_id', { onChange: (e) => pick(e.target.value) })}><option value="">Select in-transit dispatch…</option>{transit.map((t) => <option key={t.id} value={t.id}>{t.po_number} · {t.lot_number} · {num(t.quantity)} {t.uom}</option>)}</select></Field>
            <Field label="Vehicle number" error={errors.vehicle_number?.message}><input className="input" {...register('vehicle_number')} /></Field>
            <Field label="Carrier" error={errors.carrier?.message}><input className="input" {...register('carrier')} /></Field>
            <div className="grid grid-cols-2 gap-3"><Field label="Dock number" error={errors.dock_number?.message}><input className="input" placeholder="Dock 2" {...register('dock_number')} /></Field>
              <Field label="Arrival time" error={errors.arrived_at?.message}><input type="datetime-local" className="input" {...register('arrived_at')} /></Field></div>
            <Field label="Remarks"><textarea rows={2} className="input" {...register('remarks')} /></Field>
            <button className="btn-primary w-full" disabled={isSubmitting}>Record arrival</button>
          </form></Card>}
        <div className={`space-y-4 ${canEdit ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <Card><div className="border-b border-slate-100 px-4 py-3 font-semibold">Shipment pipeline</div>
            {disp.loading ? <Spinner /> : <DataTable rows={[...awaitingDispatch.map((p) => ({ id: `po${p.id}`, po_number: p.po_number, material_name: p.material_name, lot_number: '–', quantity: p.quantity, uom: p.uom, awaiting: true })), ...disp.data.filter((x) => x.status !== 'Received')]} empty="Nothing in the pipeline" cols={[
              { key: 'po_number', label: 'PO', className: 'font-semibold' }, { key: 'material_name', label: 'Material' }, { key: 'lot_number', label: 'Lot' }, { key: 'quantity', label: 'Qty', render: (r) => `${num(r.quantity)} ${r.uom}` },
              { key: 'status', label: 'Stage', render: (r) => r.awaiting ? <Badge>Awaiting Dispatch</Badge> : stage(r) }, { key: 'expected_arrival', label: 'ETA / Arrived', render: (r) => r.awaiting ? '–' : r.arrived_at ? dt(r.arrived_at) : dt(r.expected_arrival) }]} />}</Card>
          <Card><div className="border-b border-slate-100 px-4 py-3 font-semibold">Gate log</div>
            <DataTable rows={gate.data} empty="No arrivals recorded" cols={[{ key: 'po_number', label: 'PO', className: 'font-semibold' }, { key: 'vehicle_number', label: 'Vehicle' }, { key: 'dock_number', label: 'Dock' }, { key: 'carrier', label: 'Carrier' },
              { key: 'arrived_at', label: 'Arrived', render: (r) => dt(r.arrived_at) }, { key: 'recorded_by', label: 'By' }, { key: 'remarks', label: 'Remarks' }]} /></Card>
        </div>
      </div>
    </>
  );
}
