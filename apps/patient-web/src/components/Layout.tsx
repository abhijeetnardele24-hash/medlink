import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Calendar, Clock, User, LogOut, FileText, Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationCenter } from './NotificationCenter';
import { NetworkSyncIndicator } from './NetworkSyncIndicator';

export const Layout: React.FC = () => {
  const { logout, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-base)]">
      {/* Mobile Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[280px] border-r border-[var(--border)] flex flex-col bg-[var(--bg-surface)] transition-transform duration-200 md:static md:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        
        <div className="py-8 px-6 flex items-center justify-between border-b border-[var(--border)]">
          <div>
            <h2 className="text-[1.75rem] font-black m-0 tracking-[0.12em] uppercase text-[var(--text-main)] font-['Inter',sans-serif]">
              Med<span className="font-light">Link</span>
            </h2>
            <p className="text-xs text-[var(--accent)] font-medium m-0 tracking-[0.05em] uppercase mt-1">Patient Portal</p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-elevated)]"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="py-8 px-4 flex-1 flex flex-col gap-2" onClick={() => setMobileMenuOpen(false)}>
          <NavLink to="/" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`} end>
            <Calendar size={20} /> Appointments
          </NavLink>
          <NavLink to="/history" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <Clock size={20} /> Appt History
          </NavLink>
          <NavLink to="/profile" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <User size={20} /> Health Profile
          </NavLink>
          <NavLink to="/medical-records" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <FileText size={20} /> Medical Records
          </NavLink>
        </nav>

        <div className="py-8 px-4 border-t border-[var(--border)]">
          <div className="flex items-center gap-4 mb-4 px-4">
            <div className="w-9 h-9 rounded-full bg-[var(--bg-surface-elevated)] flex items-center justify-center">
              <User size={18} className="text-[var(--text-muted)]" />
            </div>
            <div className="overflow-hidden">
              <div className="text-sm font-semibold whitespace-nowrap text-ellipsis">{user?.displayName || user?.email}</div>
              <div className="text-xs text-[var(--text-muted)]">Patient</div>
            </div>
          </div>
          
          <button onClick={logout} className="sidebar-link w-full border-none bg-transparent cursor-pointer text-[var(--danger)]">
            <LogOut size={20} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative flex flex-col min-w-0">
        <header className="h-16 border-b border-[var(--border)] flex items-center justify-between md:justify-end px-4 md:px-8 bg-[var(--bg-surface)] shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="md:hidden p-2 rounded-lg text-[var(--text-main)] hover:bg-[var(--bg-surface-elevated)]"
            aria-label="Open navigation"
          >
            <Menu size={22} />
          </button>
          <div className="flex items-center">
            <NetworkSyncIndicator />
            <NotificationCenter />
          </div>
        </header>
        <div className="flex-1 p-0">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
