import { Navigate, Route, Routes } from 'react-router-dom';
import { ReactNode } from 'react';
import { useAuth } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import { Spinner } from './components/ui';
import { Role } from './types';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import PurchaseOrders from './pages/PurchaseOrders';
import Dispatches from './pages/Dispatches';
import GateArrival from './pages/GateArrival';
import StoresReceipt from './pages/StoresReceipt';
import StockLedger from './pages/StockLedger';
import Production from './pages/Production';
import Alerts from './pages/Alerts';
import Reports from './pages/Reports';
import Timeline from './pages/Timeline';
import UsersPage from './pages/Users';
import SettingsPage from './pages/Settings';

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  return user ? <>{children}</> : <Navigate to="/login" replace />;
}
export function RoleGate({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  if (user && roles.includes(user.role)) return <>{children}</>;
  return <div className="card mx-auto mt-10 max-w-md p-8 text-center"><h2 className="text-lg font-semibold">Access restricted</h2><p className="mt-1 text-sm text-slate-500">Your role does not have access to this page.</p></div>;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route element={<Protected><AppLayout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="purchase-orders" element={<PurchaseOrders />} />
        <Route path="dispatches" element={<Dispatches />} />
        <Route path="gate-arrival" element={<GateArrival />} />
        <Route path="stores-receipt" element={<StoresReceipt />} />
        <Route path="stock-ledger" element={<StockLedger />} />
        <Route path="production" element={<Production />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="reports" element={<RoleGate roles={['supply_chain_manager', 'plant_leader', 'production_supervisor']}><Reports /></RoleGate>} />
        <Route path="timeline" element={<RoleGate roles={['supply_chain_manager', 'plant_leader']}><Timeline /></RoleGate>} />
        <Route path="users" element={<RoleGate roles={['plant_leader']}><UsersPage /></RoleGate>} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
