import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePlus2,
  ClipboardList,
  UserCircle,
  SearchCheck,
  Users,
  GitBranch,
  Settings2,
  ShieldAlert,
  BarChart3,
  CheckSquare,
  History,
  LogOut,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatRole, getInitials } from '../utils/formatters';

function getNavItems(role) {
  if (role === 'administrator') {
    return [
      { to: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/users', label: 'User Management', icon: Users },
      { to: '/admin/leave-config', label: 'Leave Categories & Balances', icon: Settings2 },
      { to: '/admin/workflows', label: 'Approval Workflows', icon: GitBranch },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldAlert },
      { to: '/reports', label: 'Reports & Exports', icon: BarChart3 },
      { to: '/profile', label: 'My Profile', icon: UserCircle },
    ];
  }
  if (role === 'admin_staff') {
    return [
      { to: '/staff', label: 'Staff Dashboard', icon: LayoutDashboard, end: true },
      { to: '/staff/applications', label: 'Verify & Forward', icon: SearchCheck },
      { to: '/staff/personnel-history', label: 'Personnel History', icon: Users },
      { to: '/reports', label: 'Reports & Exports', icon: BarChart3 },
      { to: '/profile', label: 'My Profile', icon: UserCircle },
    ];
  }
  if (role === 'approving_officer') {
    return [
      { to: '/officer', label: 'Officer Dashboard', icon: LayoutDashboard, end: true },
      { to: '/officer/reviews', label: 'Review Applications', icon: CheckSquare },
      { to: '/officer/history', label: 'My Decision History', icon: History },
      { to: '/reports', label: 'Approval Reports', icon: BarChart3 },
      { to: '/profile', label: 'My Profile', icon: UserCircle },
    ];
  }
  return [
    { to: '/personnel', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/personnel/apply', label: 'Apply for Leave', icon: FilePlus2 },
    { to: '/personnel/applications', label: 'My Applications', icon: ClipboardList },
    { to: '/profile', label: 'My Profile', icon: UserCircle },
  ];
}

export default function DashboardLayout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = getNavItems(user?.role);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-army-dark text-white">
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-army-mossDark flex items-center justify-center border border-army-moss/40 shrink-0">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-wide leading-tight">UNIT LEAVE PORTAL</h1>
            <p className="text-[11px] text-army-gray truncate">LAN Administrative Prototype</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-army-mossDark text-white shadow-sm border border-army-reseda/50'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 bg-black/15">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-army-reseda text-white flex items-center justify-center text-xs font-bold shrink-0">
            {getInitials(user?.full_name || user?.username)}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">{user?.full_name || user?.username}</p>
            <p className="text-[11px] text-army-gray truncate">
              {user?.personnel_id || user?.username} · {formatRole(user?.role)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F7F4]">
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 no-print">
        <div className="fixed inset-y-0 left-0 w-64 z-30">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex no-print">
          <div className="w-64 h-full shadow-2xl">
            <SidebarContent />
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setSidebarOpen(false)}
          >
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="m-3 p-2 rounded-lg bg-white text-army-dark"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Prototype Disclaimer Bar */}
        <div className="bg-army-mossDark text-white/95 text-[11px] px-4 py-1.5 flex items-center justify-between gap-2 no-print">
          <span>
            Internal Administrative Prototype (Fictional Development Data) — Not an officially approved military system.
          </span>
          <span className="hidden sm:inline text-army-gray">Central LAN Database Connected</span>
        </div>

        {/* Top Header */}
        <header className="bg-white border-b border-army-gray/50 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="md:hidden p-2 rounded-lg border border-army-gray/70 text-army-dark hover:bg-army-gray/20"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-army-dark leading-tight">{title}</h2>
              {subtitle && <p className="text-xs text-army-dark/65 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
