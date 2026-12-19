import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, Truck, DoorOpen, PackageCheck, BookOpen, Factory, Bell, BarChart3, History, Users, Settings, LogOut, Menu, X, Wifi, WifiOff, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLive } from '../context/LiveContext';
import { Logo, FactoryArt } from '../components/ui';
import { ROLE_LABEL } from '../types';
import { dt } from '../utils/format';

const NAV = [
  ['/', 'Dashboard', LayoutDashboard], ['/purchase-orders', 'Purchase Orders', ClipboardList], ['/dispatches', 'Dispatch Management', Truck], ['/gate-arrival', 'Gate Arrival', DoorOpen],
  ['/stores-receipt', 'Stores Receipt', PackageCheck], ['/stock-ledger', 'Stock Ledger', BookOpen], ['/production', 'Production Readiness', Factory], ['/alerts', 'Alerts & Notifications', Bell],
  ['/reports', 'Reports & Analytics', BarChart3], ['/timeline', 'Activity Timeline', History], ['/users', 'User Management', Users], ['/settings', 'Settings', Settings],
] as const;

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { connected, notices, unread, toast, clearToast, markRead } = useLive();
  const [open, setOpen] = useState(false);
  const [bell, setBell] = useState(false);
  const nav = useNavigate();
  return (
    <div className="flex min-h-screen">
      {open && <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col overflow-hidden bg-white shadow-xl transition-transform lg:static lg:translate-x-0 lg:shadow-none lg:border-r lg:border-slate-200 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-5 py-5"><Logo /><button className="lg:hidden" onClick={() => setOpen(false)}><X size={20} /></button></div>
        <nav className="relative z-10 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {NAV.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800'}`}>
              <Icon size={18} />{label}
              {label.startsWith('Alerts') && unread > 0 && <span className="ml-auto rounded-full bg-sun-400 px-1.5 text-[10px] font-bold text-slate-900">{unread}</span>}
            </NavLink>
          ))}
        </nav>
        <FactoryArt className="pointer-events-none absolute bottom-0 h-32 w-full opacity-40" />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-8">
          <button className="rounded-lg p-2 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)}><Menu size={20} /></button>
          <div className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold lg:flex ${connected ? 'bg-brand-100 text-brand-700' : 'bg-sun-100 text-yellow-800'}`}>
            {connected ? <Wifi size={14} /> : <WifiOff size={14} />}{connected ? 'Live updates on' : 'Offline – polling every 10s'}
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <button className="relative rounded-lg p-2 hover:bg-slate-100" onClick={() => setBell(!bell)}><Bell size={19} />{unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}</button>
              {bell && (
                <div className="card absolute right-0 mt-2 w-80 max-w-[85vw] overflow-hidden">
                  <div className="border-b px-4 py-2 text-sm font-semibold">Notifications</div>
                  <div className="max-h-80 divide-y overflow-y-auto">
                    {notices.slice(0, 12).map((n) => <button key={n.id} onClick={() => markRead(n.id)} className={`block w-full px-4 py-2.5 text-left text-xs hover:bg-slate-50 ${n.is_read ? 'text-slate-400' : 'text-slate-700'}`}><div className="font-medium">{n.message}</div><div className="mt-0.5 text-[10px] text-slate-400">{dt(n.created_at)}</div></button>)}
                    {!notices.length && <div className="p-6 text-center text-xs text-slate-400">Nothing yet</div>}
                  </div>
                </div>
              )}
            </div>
            <div className="hidden text-right sm:block"><div className="text-sm font-semibold leading-tight">{user?.name}</div><div className="text-xs text-slate-500">{user && ROLE_LABEL[user.role]}</div></div>
            <button className="btn-ghost !px-3" onClick={() => { logout(); nav('/login'); }} title="Log out"><LogOut size={16} /><span className="hidden sm:inline">Logout</span></button>
          </div>
        </header>
        <main className="relative flex-1 p-4 lg:p-8"><Outlet /></main>
      </div>
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-[fadeIn_.2s] cursor-pointer" onClick={clearToast}>
          <div className={`card flex gap-3 border-l-4 p-4 ${toast.severity === 'critical' ? 'border-l-red-500' : toast.severity === 'warning' ? 'border-l-sun-500' : 'border-l-brand-500'}`}>
            {toast.severity === 'critical' || toast.severity === 'warning' ? <AlertTriangle className="shrink-0 text-yellow-600" size={20} /> : <CheckCircle2 className="shrink-0 text-brand-600" size={20} />}
            <div className="text-sm">{toast.message}</div>
          </div>
        </div>
      )}
    </div>
  );
}
