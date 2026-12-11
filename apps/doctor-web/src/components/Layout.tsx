import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Calendar, Clock, User, LogOut, Users, Menu, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { NotificationCenter } from './NotificationCenter';
import { NetworkSyncIndicator } from './NetworkSyncIndicator';

export const Layout: React.FC = () => {
  const { logout, user, profile } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const rawName = (profile?.fullName || user?.displayName || '').replace(/^Dr\.?\s+/i, '').trim();
  const doctorDisplayName = rawName ? `Dr. ${rawName}` : 'Doctor';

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
            <h2 style={{ fontSize: '1.75rem', fontWeight: 900, margin: 0, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-main)', fontFamily: '"Inter", sans-serif' }}>
              Med<span style={{ fontWeight: 300 }}>Link</span>
            </h2>
            <p style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 500, margin: 0, letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: '0.25rem' }}>Doctor Portal</p>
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

        <nav style={{ padding: '2rem 1rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }} onClick={() => setMobileMenuOpen(false)}>
          <NavLink to="/" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`} end>
            <Calendar size={20} /> Dashboard
          </NavLink>
          <NavLink to="/patients" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <Users size={20} /> My Patients
          </NavLink>
          <NavLink to="/availability" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <Clock size={20} /> Availability
          </NavLink>
          <NavLink to="/profile" className={({isActive}) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <User size={20} /> Profile
          </NavLink>
        </nav>

        <div style={{ padding: '2rem 1rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem', padding: '0 1rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '18px', background: 'var(--bg-surface-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <User size={18} color="var(--text-muted)" />
            </div>
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{doctorDisplayName}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user?.email}</div>
            </div>
          </div>
          
          <button onClick={logout} className="sidebar-link" style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--danger)' }}>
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
        <div style={{ flex: 1, padding: '0' }}>
          <Outlet />
        </div>
      </main>
    </div>
  );
};
