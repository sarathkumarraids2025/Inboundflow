import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import { Badge, Card, PageHeader } from '../components/ui';
import { ROLE_LABEL } from '../types';
import { PERMISSIONS } from './Users';

export default function SettingsPage() {
  const { user } = useAuth();
  const { connected } = useLive();
  if (!user) return null;
  return (
    <>
      <PageHeader title="Settings" subtitle="Your profile and connection status." />
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5"><h3 className="mb-3 font-semibold">Profile</h3><dl className="space-y-2 text-sm">{[['Name', user.name], ['Email', user.email], ['Role', ROLE_LABEL[user.role]]].map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-100 pb-2"><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></Card>
        <Card className="p-5"><h3 className="mb-3 font-semibold">Your permissions</h3><ul className="list-inside list-disc space-y-1 text-sm text-slate-600">{PERMISSIONS[user.role].map((p) => <li key={p}>{p}</li>)}</ul></Card>
        <Card className="p-5"><h3 className="mb-3 font-semibold">System</h3><div className="space-y-2 text-sm"><div className="flex justify-between"><span className="text-slate-500">Real-time connection</span><Badge tone={connected ? 'green' : 'yellow'}>{connected ? 'Socket.IO connected' : 'Polling fallback (10s)'}</Badge></div><div className="flex justify-between"><span className="text-slate-500">Data</span><span>Synthetic demo data</span></div><div className="flex justify-between"><span className="text-slate-500">Session</span><span>JWT, 8 hours</span></div></div></Card>
      </div>
    </>
  );
}
