import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ShieldAlert,
  ShieldCheck,
  LayoutDashboard,
  Users,
  Building2,
  CreditCard,
  BarChart3,
  Sliders,
  FileText,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Lock,
  Inbox,
  UserCheck,
  QrCode,
  Cpu,
  Package,
  Receipt,
  Layers,
  Settings as SettingsIcon
} from 'lucide-react';
import { useAuth } from '../../lib/auth-context.tsx';
import { getAuthHeaders } from '../../lib/fresh-test-api.ts';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

export const SuperAdminLayout: React.FC<SuperAdminLayoutProps> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Array<{
    id: string;
    title: string;
    message: string;
    read: boolean;
    link?: string;
    createdAt?: string;
  }>>([]);
  const [showNotifications, setShowNotifications] = useState(false);

  const loadNotifications = async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/crm/notifications', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { notifications?: Array<any> };
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      // ignore non-fatal notification poll error
    }
  };

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 30_000);
    return () => clearInterval(timer);
  }, [location.pathname]);

  const unreadCount = (Array.isArray(notifications) ? notifications : []).filter((n) => !n.read).length;

  const handleMarkAllRead = async () => {
    try {
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      const headers = await getAuthHeaders();
      await fetch('/api/crm/notifications/read', { method: 'POST', headers });
    } catch {
      // ignore
    }
  };

  const handleAdminLogout = async () => {
    await logout();
    navigate('/super-admin/login');
  };

  // Release 2 feature flag (SPEC.md §7 & §8: hide unfinished Release 2 sections)
  const ENABLE_RELEASE_2 = false;
  const isMasterAdmin = Boolean(user?.isMasterAdmin || user?.role === 'SUPER_ADMIN');
  const allowedEmployeeSections = Array.isArray(user?.allowedAdminSections) ? user.allowedAdminSections : [];

  const allNavItems = [
    {
      section: 'dashboard',
      label: 'Dashboard',
      path: '/super-admin',
      icon: LayoutDashboard,
      active: location.pathname === '/super-admin' || location.pathname === '/super-admin/dashboard'
    },
    {
      section: 'businesses',
      label: 'Businesses',
      path: '/super-admin/businesses',
      icon: Building2,
      active: location.pathname === '/super-admin/businesses' || location.pathname.startsWith('/super-admin/clients')
    },
    {
      section: 'subscriptions',
      label: 'Subscriptions',
      path: '/super-admin/subscriptions',
      icon: CreditCard,
      active: location.pathname === '/super-admin/subscriptions'
    },
    {
      section: 'invoices',
      label: 'Invoices',
      path: '/super-admin/invoices',
      icon: Receipt,
      active: location.pathname === '/super-admin/invoices'
    },
    ...(ENABLE_RELEASE_2
      ? [
          {
            section: 'orders',
            label: 'Standee Orders',
            path: '/super-admin/orders',
            icon: Package,
            active: location.pathname === '/super-admin/orders'
          }
        ]
      : []),
    {
      section: 'payments',
      label: 'Payments',
      path: '/super-admin/payments',
      icon: CreditCard,
      active: location.pathname === '/super-admin/payments'
    },
    {
      section: 'plans',
      label: 'Plans & Pricing',
      path: '/super-admin/plans',
      icon: Layers,
      active: location.pathname === '/super-admin/plans'
    },
    {
      section: 'dynamic-qr',
      label: 'Dynamic QR',
      path: '/super-admin/dynamic-qr',
      icon: QrCode,
      active: location.pathname === '/super-admin/dynamic-qr'
    },
    {
      section: 'ai-usage',
      label: 'AI Usage',
      path: '/super-admin/ai-usage',
      icon: Cpu,
      active: location.pathname === '/super-admin/ai-usage'
    },
    ...(isMasterAdmin
      ? [
          {
            section: 'employees',
            label: 'Employees & Access',
            path: '/super-admin/employees',
            icon: UserCheck,
            active: location.pathname === '/super-admin/employees'
          }
        ]
      : []),
    {
      section: 'leads',
      label: 'Contact Leads',
      path: '/super-admin/leads',
      icon: Inbox,
      active: location.pathname === '/super-admin/crm' || location.pathname === '/super-admin/leads'
    },
    {
      section: 'analytics',
      label: 'Analytics',
      path: '/super-admin/analytics',
      icon: BarChart3,
      active: location.pathname === '/super-admin/analytics'
    },
    {
      section: 'audit-logs',
      label: 'Audit Logs',
      path: '/super-admin/audit-logs',
      icon: FileText,
      active: location.pathname === '/super-admin/audit-logs'
    },
    {
      section: 'settings',
      label: 'Settings',
      path: '/super-admin/settings',
      icon: SettingsIcon,
      active: location.pathname === '/super-admin/settings' || location.pathname === '/super-admin/system'
    }
  ];

  const navItems = isMasterAdmin
    ? allNavItems
    : allNavItems.filter(
        (item) => item.section !== 'employees' && allowedEmployeeSections.includes(item.section)
      );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row font-sans">
      {/* Mobile Top Bar */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shadow-xs">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <span className="font-bold text-sm tracking-tight text-slate-900">Qorbiq AI Admin</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowNotifications((s) => !s)}
            className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Super Admin White/Clean Brand Sidebar */}
      <aside
        className={`${
          mobileMenuOpen ? 'block' : 'hidden'
        } md:block w-full md:w-64 bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 p-5 space-y-6 md:min-h-screen`}
      >
        <div className="space-y-6">
          {/* Header Brand */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-xs">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-extrabold text-sm tracking-tight text-slate-900 block leading-tight">
                    Qorbiq AI
                  </span>
                  <span className="text-[10px] text-blue-600 font-mono tracking-wider uppercase font-semibold">
                    {isMasterAdmin ? 'Super Admin Master' : 'Staff Portal'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowNotifications((s) => !s)}
                className="relative p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 cursor-pointer"
                aria-label="Admin Notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>

            {showNotifications && (
              <div className="mt-2 p-3 rounded-2xl bg-white border border-slate-200 shadow-lg space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900">Notifications ({unreadCount} new)</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-2 text-center">No notifications yet.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto space-y-1.5">
                    {notifications.slice(0, 8).map((n) => (
                      <Link
                        key={n.id}
                        to={n.link || '/super-admin/leads'}
                        onClick={() => setShowNotifications(false)}
                        className={`block p-2 rounded-xl border transition-colors ${
                          n.read
                            ? 'bg-slate-50 border-slate-100 text-slate-600'
                            : 'bg-blue-50/70 border-blue-200 text-slate-900'
                        }`}
                      >
                        <div className="font-bold text-[11px] leading-snug">{n.title}</div>
                        <div className="text-[10px] text-slate-600 line-clamp-2 mt-0.5">{n.message}</div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="mt-2 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="font-medium">Master Security</span>
              </span>
              <span className="font-mono text-slate-400">v3.0</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
              Management
            </div>
            {navItems.map(item => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    item.active
                      ? 'bg-blue-50 text-blue-700 shadow-xs border-r-2 border-blue-600'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${item.active ? 'text-blue-600' : 'text-slate-400'}`} />
                    <span>{item.label}</span>
                  </div>
                  {item.active && <ChevronRight className="w-3.5 h-3.5 text-blue-600 opacity-70" />}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Super Admin Session & Logout */}
        <div className="border-t border-slate-200 pt-4 space-y-3">
          <div className="px-3 py-2.5 bg-slate-50 rounded-xl space-y-1 border border-slate-200">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <ShieldAlert className="w-3 h-3 text-blue-600" />
              <span>{isMasterAdmin ? 'Master Super Admin' : 'Authorized Employee'}</span>
            </div>
            <div className="font-semibold text-xs text-slate-900 truncate">
              {user?.displayName || (isMasterAdmin ? 'Master Super Admin' : 'Employee')}
            </div>
            <div className="text-[11px] text-slate-500 truncate font-mono">{user?.email || '—'}</div>
          </div>

          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 p-4 sm:p-8 overflow-y-auto bg-slate-50">
        <div className="max-w-7xl mx-auto">{children}</div>
      </div>
    </div>
  );
};
