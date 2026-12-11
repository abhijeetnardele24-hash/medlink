import React, { useState, useRef, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useNotifications, type Notification } from '../hooks/useNotifications';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,100}$/;
const safeId = (val: unknown): string | null =>
  typeof val === 'string' && SAFE_ID_RE.test(val) ? val : null;

function resolveDoctorNotificationDestination(notification: Notification): string {
  const meta = notification.metadataJson || {};
  const type = (notification.type || '').toLowerCase();
  const entityType = typeof meta.entityType === 'string' ? meta.entityType.toLowerCase() : '';

  const appointmentId = safeId(meta.appointmentId) || (entityType === 'appointment' ? safeId(meta.entityId) : null);
  const encounterId = safeId(meta.encounterId);
  const patientId = safeId(meta.patientId) || (entityType === 'patient' ? safeId(meta.entityId) : null);

  if (type.includes('incoming_consultation') || type.includes('consultation') || entityType === 'consultation') {
    const targetId = appointmentId || encounterId || safeId(meta.entityId);
    return targetId ? `/consultation/${targetId}` : '/';
  }

  if (type.includes('message') || entityType === 'message') {
    const targetId = appointmentId || encounterId || safeId(meta.entityId);
    return targetId ? `/consultation/${targetId}` : '/';
  }

  if (type.includes('patient') || entityType === 'patient') {
    return patientId ? `/patients/${patientId}` : '/patients';
  }

  if (type.includes('prescription') || entityType === 'prescription') {
    return patientId ? `/patients/${patientId}` : '/patients';
  }

  if (type.includes('appointment') || entityType === 'appointment' || appointmentId) {
    return appointmentId ? `/?appointmentId=${appointmentId}` : '/';
  }

  return '/';
}

export const NotificationCenter: React.FC = () => {
  const { notifications, unreadCount, markAsRead } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsRead(notification.id);
    }
    setIsOpen(false);
    const destination = resolveDoctorNotificationDestination(notification);
    if (location.pathname + location.search !== destination) {
      navigate(destination);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="View notifications"
        className="relative min-w-[40px] min-h-[40px] rounded-[10px] text-[#627D98] hover:text-[#102A43] hover:bg-[#EAF0F5] flex items-center justify-center transition-colors border-0 bg-transparent cursor-pointer"
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-bold leading-none text-white bg-[#C2413B] rounded-full tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="fade-in absolute right-0 top-full mt-2 w-80 bg-white/95 backdrop-blur-xl rounded-[14px] shadow-[0_16px_40px_-8px_rgba(16,42,67,0.18)] border border-[#D9E2EC] overflow-hidden z-50 flex flex-col">
          <div style={{
            padding: '1rem',
            borderBottom: '1px solid var(--border)',
            background: 'var(--bg-surface)'
          }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>Notifications</h3>
          </div>
          
          <div style={{
            maxHeight: '350px',
            overflowY: 'auto'
          }}>
            {notifications.length === 0 ? (
              <div style={{
                padding: '2rem 1rem',
                textAlign: 'center',
                fontSize: '0.875rem',
                color: 'var(--text-muted)'
              }}>
                No notifications yet.
              </div>
            ) : (
              notifications.map((notification) => (
                <div 
                  key={notification.id} 
                  style={{
                    padding: '1rem',
                    borderBottom: '1px solid var(--border)',
                    background: notification.isRead ? 'transparent' : 'rgba(66, 63, 222, 0.05)',
                    cursor: 'pointer',
                    transition: 'background 0.2s',
                  }}
                  onMouseOver={(e) => {
                    if (notification.isRead) {
                      e.currentTarget.style.background = 'var(--bg-surface)';
                    }
                  }}
                  onMouseOut={(e) => {
                    if (notification.isRead) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
                    <p style={{ 
                      margin: 0, 
                      fontSize: '0.9rem', 
                      fontWeight: notification.isRead ? 600 : 700,
                      color: 'var(--text-main)' 
                    }}>
                      {notification.title}
                    </p>
                    {!notification.isRead && (
                      <span style={{
                        height: '8px',
                        width: '8px',
                        background: 'var(--accent)',
                        borderRadius: '50%',
                        marginTop: '6px',
                        flexShrink: 0
                      }}></span>
                    )}
                  </div>
                  <p style={{ margin: '0 0 8px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    {notification.message}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#9ca3af' }}>
                    {new Date(notification.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
