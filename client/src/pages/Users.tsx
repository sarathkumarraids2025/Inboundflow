import { useFetch } from '../hooks/useFetch';
import { Badge, Card, DataTable, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABEL } from '../types';
import { dt } from '../utils/format';

export const PERMISSIONS: Record<string, string[]> = {
  supply_chain_manager: ['Create & manage purchase orders', 'Register dispatches', 'Monitor inbound materials', 'View analytics and audit trail'],
  gate_stores_staff: ['Record gate arrivals', 'Verify quantities and confirm stores receipts', 'Report damaged or rejected material'],
  production_supervisor: ['View stock and material availability', 'Create production orders', 'Review readiness and shortages'],
  plant_leader: ['View everything (read-only)', 'Reports, analytics and team performance', 'Manage user overview'],
};
export default function UsersPage() {
  const { data, loading } = useFetch<any[]>('/users', []);
  return (
    <>
      <PageHeader title="User Management" subtitle="Demo accounts and what each role can do. Permissions are enforced by the API." />
      <Card className="mb-4">{loading ? <Spinner /> : <DataTable rows={data} cols={[{ key: 'name', label: 'Name', className: 'font-semibold' }, { key: 'email', label: 'Email' }, { key: 'role', label: 'Role', render: (r) => <Badge tone="green">{ROLE_LABEL[r.role as keyof typeof ROLE_LABEL]}</Badge> }, { key: 'created_at', label: 'Created', render: (r) => dt(r.created_at.replace(' ', 'T') + 'Z') }]} />}</Card>
      <div className="grid gap-4 md:grid-cols-2">{Object.entries(PERMISSIONS).map(([r, p]) => <Card key={r} className="p-5"><h3 className="mb-2 font-semibold">{ROLE_LABEL[r as keyof typeof ROLE_LABEL]}</h3><ul className="list-inside list-disc space-y-1 text-sm text-slate-600">{p.map((x) => <li key={x}>{x}</li>)}</ul></Card>)}</div>
    </>
  );
}
