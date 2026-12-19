import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Alert, Card, DataTable, Field, Modal, PageHeader, Pct, Spinner, StatusBadge } from '../components/ui';
import { d, errMsg, num } from '../utils/format';

const schema = z.object({
  order_number: z.string().trim().min(1, 'Production order ID is required'), product_name: z.string().trim().min(1, 'Product name is required'),
  planned_qty: z.number({ invalid_type_error: 'Enter a quantity' }).positive('Must be greater than 0'), scheduled_for: z.string().min(1, 'Schedule date is required'),
  materials: z.array(z.object({ material_id: z.coerce.number().int().positive('Select a material'), required_qty: z.number({ invalid_type_error: 'Enter a quantity' }).positive('Must be greater than 0') })).min(1, 'Add at least one material'),
});

export default function Production() {
  const { user } = useAuth();
  const canEdit = user?.role === 'production_supervisor';
  const { data, loading, reload } = useFetch<any[]>('/production/readiness', []);
  const mats = useFetch<any[]>('/materials', []);
  const [open, setOpen] = useState(false); const [error, setError] = useState(''); const [msg, setMsg] = useState('');
  const { register, control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<any>({ resolver: zodResolver(schema), defaultValues: { materials: [{ material_id: '' as any, required_qty: undefined as any }] } });
  const { fields, append, remove } = useFieldArray({ control, name: 'materials' });
  const submit = handleSubmit(async (v) => {
    setError('');
    try { const r = (await api.post('/production', v)).data; setMsg(`${r.order_number} created: ${r.status}.`); setOpen(false); reset(); reload(); } catch (e) { setError(errMsg(e)); }
  });
  const counts = ['READY', 'PARTIALLY READY', 'NOT READY'].map((s) => [s, data.filter((o) => o.status === s).length] as const);
  return (
    <>
      <PageHeader title="Production Readiness" subtitle="Availability is calculated from accepted stock only.">
        {canEdit && <button className="btn-primary" onClick={() => { setError(''); setOpen(true); }}><Plus size={16} />New production order</button>}
      </PageHeader>
      {msg && <div className="mb-4"><Alert tone="green">{msg}</Alert></div>}
      <div className="mb-4 grid grid-cols-3 gap-3">{counts.map(([s, c]) => <Card key={s} className="p-4 text-center"><div className="text-2xl font-bold">{c}</div><StatusBadge status={s} /></Card>)}</div>
      {loading ? <Spinner /> : <div className="space-y-4">{data.map((o) => (
        <Card key={o.id}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div><div className="font-semibold">{o.order_number} · {o.product_name}</div><div className="text-xs text-slate-500">Planned {num(o.planned_qty)} units · scheduled {d(o.scheduled_for)} · by {o.created_by_name}</div></div>
            <div className="flex items-center gap-3"><Pct v={Math.round(o.overall_availability_pct)} /><StatusBadge status={o.status} /></div>
          </div>
          <DataTable rows={o.materials} cols={[{ key: 'name', label: 'Material', render: (r) => <div>{r.name}<div className="text-xs text-slate-400">{r.part_number}</div></div> }, { key: 'required_qty', label: 'Required', render: (r) => `${num(r.required_qty)} ${r.uom}` },
            { key: 'available_stock', label: 'Available', render: (r) => `${num(r.available_stock)} ${r.uom}` }, { key: 'shortage_qty', label: 'Shortage', render: (r) => r.shortage_qty ? <b className="text-red-600">{num(r.shortage_qty)}</b> : <span className="text-brand-600">None</span> },
            { key: 'availability_pct', label: 'Availability', render: (r) => <Pct v={r.availability_pct} /> }, { key: 'suggested_procurement_qty', label: 'Suggested procurement', render: (r) => r.suggested_procurement_qty ? `${num(r.suggested_procurement_qty)} ${r.uom}` : '–' }]} />
        </Card>))}
        {!data.length && <Card><DataTable rows={[]} empty="No production orders yet" cols={[]} /></Card>}</div>}
      <p className="mt-4 text-xs text-slate-400">READY = every material covered. PARTIALLY READY = at least one material covered, others short. NOT READY = no material fully covered. Stock is not reserved between production orders.</p>
      <Modal open={open} onClose={() => setOpen(false)} title="New production order" wide>
        <form onSubmit={submit} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Production order ID" error={errors.order_number?.message}><input className="input" placeholder="PRD-2001" {...register('order_number')} /></Field>
            <Field label="Product name" error={errors.product_name?.message}><input className="input" {...register('product_name')} /></Field>
            <Field label="Planned production quantity" error={errors.planned_qty?.message}><input type="number" step="any" className="input" {...register('planned_qty', { valueAsNumber: true })} /></Field>
            <Field label="Production schedule" error={errors.scheduled_for?.message}><input type="date" className="input" {...register('scheduled_for')} /></Field>
          </div>
          <div><div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">Required materials</span><button type="button" className="btn-ghost !py-1" onClick={() => append({ material_id: '' as any, required_qty: undefined as any })}><Plus size={14} />Add</button></div>
            {fields.map((f, i) => (
              <div key={f.id} className="mb-2 grid grid-cols-[1fr_130px_36px] items-start gap-2">
                <Field label="" error={errors.materials?.[i]?.material_id?.message}><select className="input" {...register(`materials.${i}.material_id` as const)}><option value="">Select material…</option>{mats.data.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.uom})</option>)}</select></Field>
                <Field label="" error={errors.materials?.[i]?.required_qty?.message}><input type="number" step="any" placeholder="Qty" className="input" {...register(`materials.${i}.required_qty` as const, { valueAsNumber: true })} /></Field>
                <button type="button" className="mt-2 rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => fields.length > 1 && remove(i)}><Trash2 size={16} /></button>
              </div>))}
            {errors.materials?.message && <p className="text-xs text-red-600">{String(errors.materials.message)}</p>}</div>
          <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" disabled={isSubmitting}>Create order</button></div>
        </form>
      </Modal>
    </>
  );
}
