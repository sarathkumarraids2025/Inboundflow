import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ArrowRight, CheckCircle2, ClipboardList, DoorOpen, Factory, LogIn, ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Alert, Field, Logo } from '../components/ui';
import { errMsg } from '../utils/format';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const DEMO = [
  { label: 'Supply Chain Manager', email: 'manager@inboundflow.demo', icon: ClipboardList, tag: 'POs & Dispatch' },
  { label: 'Gate & Stores Staff', email: 'gate@inboundflow.demo', icon: DoorOpen, tag: 'Gate & Receipt' },
  { label: 'Production Supervisor', email: 'production@inboundflow.demo', icon: Factory, tag: 'Readiness' },
  { label: 'Plant Leader', email: 'leader@inboundflow.demo', icon: ShieldCheck, tag: 'Full Oversight' },
];

const PIPELINE = ['PO Created', 'Dispatch', 'Gate Arrival', 'Stores Receipt', 'Stock Ledger', 'Production'];

export default function Login() {
  const { login } = useAuth();
  const [error, setError] = useState('');
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<any>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const selectedEmail = watch('email');

  const submit = handleSubmit(async (v) => {
    setError('');
    try {
      await login(v.email, v.password);
    } catch (e) {
      setError(errMsg(e));
    }
  });

  return (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden bg-brand-900 p-4 sm:p-6"
      style={{
        backgroundImage:
          "linear-gradient(125deg, rgba(19,65,40,0.88) 0%, rgba(26,100,57,0.72) 52%, rgba(254,249,195,0.28) 100%), url('/images/factory-hero.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(250,204,21,0.16),transparent_45%)]" />

      <div className="relative z-10 grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white/95 shadow-2xl ring-1 ring-white/40 backdrop-blur-md md:grid-cols-12">
        <div
          className="relative hidden flex-col justify-between overflow-hidden p-9 text-white md:col-span-6 md:flex"
          style={{
            backgroundImage:
              "linear-gradient(160deg, rgba(19,65,40,0.92) 0%, rgba(31,125,72,0.84) 70%, rgba(19,65,40,0.94) 100%), url('/images/warehouse-docks.jpg')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <div className="flex items-center justify-between">
            <Logo light />
            <span className="rounded-full bg-sun-400/20 px-3 py-1 text-[11px] font-semibold tracking-wide text-sun-200 ring-1 ring-sun-400/40">
              CV-P03-043
            </span>
          </div>

          <div className="my-10 space-y-6">
            <div>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
                Smart material tracking to <span className="text-sun-400">production readiness</span>.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-brand-100">
                Real-time inbound visibility from factory gate to assembly floor. Stock increases only after verified stores acceptance—never on gate arrival alone.
              </p>
            </div>

            <div className="grid gap-2.5 text-xs text-brand-50">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 size={16} className="shrink-0 text-sun-400" />
                <span>Duplicate-receipt & over-quantity protection inside SQLite transactions</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck size={16} className="shrink-0 text-sun-400" />
                <span>Immutable stock ledger & append-only audit trail</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Factory size={16} className="shrink-0 text-sun-400" />
                <span>Live Socket.IO alerts with automatic polling fallback</span>
              </div>
            </div>

            <div className="rounded-xl bg-white/10 p-3.5 ring-1 ring-white/15 backdrop-blur-sm">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-sun-200">Tracked Workflow</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-white">
                {PIPELINE.map((step, i) => (
                  <span key={step} className="flex items-center gap-1.5">
                    <span className="rounded-md bg-white/15 px-2 py-0.5">{step}</span>
                    {i < PIPELINE.length - 1 && <ArrowRight size={12} className="text-sun-400" />}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-brand-200/90">
            Code Variant National Level Hackathon · Protocol 03 · Synthetic demo data only
          </p>
        </div>

        <form onSubmit={submit} className="flex flex-col justify-center space-y-5 bg-white p-7 sm:p-10 md:col-span-6">
          <div className="md:hidden"><Logo /></div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign in to InboundFlow</h1>
            <p className="mt-1 text-sm text-slate-500">Enter your credentials or select a demo role to fill automatically.</p>
          </div>

          {error && <Alert>{error}</Alert>}

          <div className="space-y-4">
            <Field label="Email address" error={errors.email?.message}>
              <input
                className="input"
                type="email"
                placeholder="name@inboundflow.demo"
                autoComplete="username"
                {...register('email')}
              />
            </Field>
            <Field label="Password" error={errors.password?.message}>
              <input
                type="password"
                className="input"
                placeholder="••••••••"
                autoComplete="current-password"
                {...register('password')}
              />
            </Field>
          </div>

          <button className="btn-primary w-full py-2.5 text-sm shadow-md" disabled={isSubmitting}>
            <LogIn size={16} />
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>

          <div className="rounded-xl border border-sun-200 bg-sun-50/80 p-3.5">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-yellow-900">Quick-fill demo accounts</span>
              <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-yellow-800 ring-1 ring-sun-200">
                Demo@123
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DEMO.map(({ label, email, icon: Icon, tag }) => {
                const active = selectedEmail === email;
                return (
                  <button
                    type="button"
                    key={email}
                    onClick={() => {
                      setValue('email', email, { shouldValidate: true });
                      setValue('password', 'Demo@123', { shouldValidate: true });
                      setError('');
                    }}
                    className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ring-1 ${
                      active
                        ? 'bg-brand-600 text-white ring-brand-600 shadow-sm'
                        : 'bg-white text-slate-700 ring-slate-200 hover:bg-brand-50 hover:ring-brand-300'
                    }`}
                  >
                    <span className={`rounded-md p-1.5 ${active ? 'bg-white/20 text-sun-300' : 'bg-brand-50 text-brand-700'}`}>
                      <Icon size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{label}</span>
                      <span className={`block truncate text-[10px] ${active ? 'text-brand-100' : 'text-slate-400'}`}>{tag}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
