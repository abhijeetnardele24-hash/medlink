import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import {
  CalendarCheck,
  Users,
  Clock,
  UserCircle2,
  LogOut,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationCenter } from './NotificationCenter';
import { NetworkSyncIndicator } from './NetworkSyncIndicator';
import { MedLinkLogo } from './ui';
import { formatDoctorName, getInitials } from '../lib/formatters';

function getWorkspaceLabel(pathname: string): string {
  if (pathname.startsWith('/patients/')) return 'Patient Chart';
  if (pathname === '/patients') return 'Patient Roster';
  if (pathname === '/availability') return 'Schedule';
  if (pathname === '/profile') return 'Clinician Profile';
  return 'Clinical Command Center';
}

export const Layout: React.FC = () => {
  const { logout, user, profile } = useAuth();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const doctorDisplayName = formatDoctorName(profile?.fullName || user?.displayName);
  const initials = getInitials(profile?.fullName || user?.displayName);
  const workspaceLabel = getWorkspaceLabel(location.pathname);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('keydown', onKey);
      document.addEventListener('mousedown', onClick);
    }
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [menuOpen]);

  const navItems = [
    { to: '/', label: 'Today', icon: CalendarCheck, end: true },
    { to: '/patients', label: 'Patients', icon: Users, end: false },
    { to: '/availability', label: 'Schedule', icon: Clock, end: false },
    { to: '/profile', label: 'Profile', icon: UserCircle2, end: false },
  ];

  return (
    <div className="h-screen flex bg-[#F4F7FA] text-[#334E68] overflow-hidden">
      {/* Desktop (248px) & Tablet (80px) Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:w-[80px] lg:w-[248px] shrink-0 flex-col bg-white border-r border-[#D9E2EC] h-full z-30"
      >
        {/* Brand Header */}
        <div className="h-16 px-4 lg:px-5 flex items-center justify-center lg:justify-start border-b border-[#D9E2EC] shrink-0">
          <Link
            to="/"
            className="flex items-center no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-lg"
          >
            <span className="hidden lg:block">
              <MedLinkLogo subtitle="Doctor Portal" variant="doctor" />
            </span>
            <span className="lg:hidden">
              <MedLinkLogo compact variant="doctor" />
            </span>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-2.5 lg:px-3 py-4 flex flex-col gap-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={label}
              aria-label={label}
              className={({ isActive }) =>
                `flex items-center justify-center lg:justify-start gap-3 min-h-[44px] px-3 rounded-[10px] text-[14px] no-underline transition-colors duration-150 border-l-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold border-l-[#2563EB]'
                    : 'text-[#334E68] hover:bg-[#EAF0F5] hover:text-[#102A43] font-medium border-l-transparent'
                }`
              }
            >
              <Icon size={19} className="shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Bottom Identity */}
        <div className="px-2.5 lg:px-3 py-3 border-t border-[#D9E2EC] flex flex-col gap-1.5 shrink-0">
          <div className="hidden lg:flex items-center gap-2 px-3 py-1 text-[12px] text-[#627D98]">
            <ShieldCheck size={14} className="text-[#0F8F83] shrink-0" aria-hidden="true" />
            <span className="truncate">Encrypted clinical session</span>
          </div>
          <Link
            to="/profile"
            title={doctorDisplayName}
            className="flex items-center justify-center lg:justify-start gap-2.5 p-2 rounded-[10px] hover:bg-[#EAF0F5] transition-colors no-underline"
          >
            <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] border border-[#D9E2EC] text-[#102A43] font-semibold text-[13px] flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="hidden lg:block min-w-0 flex-1">
              <div className="text-[13px] font-semibold text-[#102A43] truncate">
                {doctorDisplayName}
              </div>
              <div className="text-[12px] text-[#627D98] truncate">
                {user?.email || 'Clinician'}
              </div>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_rgba(37,99,235,0.05),_transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(15,143,131,0.04),_transparent_50%)]">
        {/* Sticky Top Application Bar (Liquid Glass) */}
        <header className="z-20 h-14 sm:h-16 bg-white/75 backdrop-blur-xl border-b border-[#D9E2EC]/80 shadow-[0_1px_12px_rgba(16,42,67,0.04)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="md:hidden flex items-center no-underline shrink-0">
              <MedLinkLogo compact variant="doctor" />
            </Link>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[14px] font-semibold text-[#102A43] truncate">
                {workspaceLabel}
              </span>
              <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-[6px] bg-[#EAF0F5]/80 text-[#334E68] text-[12px] font-medium tabular-nums">
                {new Date().toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              to="/patients"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-medium text-[#334E68] hover:text-[#102A43] hover:bg-[#EAF0F5]/80 transition-colors no-underline"
            >
              <Users size={15} aria-hidden="true" />
              <span>Patients</span>
            </Link>
            <NetworkSyncIndicator />
            <NotificationCenter />

            {/* Avatar Account Menu */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="min-h-[40px] px-2 rounded-[10px] hover:bg-[#EAF0F5] flex items-center gap-1.5 border-0 bg-transparent cursor-pointer transition-colors"
              >
                <span className="w-8 h-8 rounded-[8px] bg-[#EAF0F5] border border-[#D9E2EC] text-[#102A43] font-semibold text-[12px] flex items-center justify-center">
                  {initials}
                </span>
                <ChevronDown size={14} className="text-[#627D98] hidden sm:block" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 bg-white border border-[#D9E2EC] rounded-[12px] shadow-[0_10px_25px_-5px_rgba(16,42,67,0.12)] py-1.5 z-50"
                >
                  <div className="px-3.5 py-2 border-b border-[#D9E2EC]">
                    <div className="text-[13px] font-semibold text-[#102A43] truncate">
                      {doctorDisplayName}
                    </div>
                    <div className="text-[12px] text-[#627D98] truncate">{user?.email}</div>
                  </div>
                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[#334E68] hover:bg-[#F4F7FA] no-underline"
                  >
                    <UserCircle2 size={16} aria-hidden="true" /> Clinician Profile
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-[14px] text-[#C2413B] hover:bg-[#FCECEA] border-0 bg-transparent cursor-pointer text-left"
                  >
                    <LogOut size={16} aria-hidden="true" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Page Container */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-8">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile 4-Item Bottom Navigation (Liquid Glass) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 bg-white/85 backdrop-blur-xl border-t border-[#D9E2EC]/80 shadow-[0_-4px_20px_rgba(16,42,67,0.06)] md:hidden grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
      >
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 min-h-[56px] py-1.5 text-[12px] no-underline transition-colors ${
                isActive
                  ? 'text-[#2563EB] font-semibold'
                  : 'text-[#627D98] hover:text-[#102A43] font-medium'
              }`
            }
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
