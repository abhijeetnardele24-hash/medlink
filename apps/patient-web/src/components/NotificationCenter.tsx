import React, { useState, useRef, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useNotifications, type Notification } from '../hooks/useNotifications';
import { usePushNotifications } from '../hooks/usePushNotifications';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,100}$/;
const safeId = (val: unknown): string | null =>
  typeof val === 'string' && SAFE_ID_RE.test(val) ? val : null;

function resolvePatientNotificationDestination(notification: Notification): string {
  const meta = notification.metadataJson || {};
  const type = (notification.type || '').toLowerCase();
  const entityType = typeof meta.entityType === 'string' ? meta.entityType.toLowerCase() : '';

  const appointmentId = safeId(meta.appointmentId) || (entityType === 'appointment' ? safeId(meta.entityId) : null);
  const encounterId = safeId(meta.encounterId);
  const prescriptionId = safeId(meta.prescriptionId) || (entityType === 'prescription' ? safeId(meta.entityId) : null);

  if (type.includes('incoming_consultation') || type.includes('consultation') || entityType === 'consultation') {
    const targetId = appointmentId || encounterId || safeId(meta.entityId);
    return targetId ? `/consultation/${targetId}` : '/';
  }

  if (type.includes('message') || entityType === 'message') {
    const targetId = appointmentId || encounterId || safeId(meta.entityId);
    return targetId ? `/consultation/${targetId}` : '/history';
  }

  if (type.includes('summary') || entityType === 'summary') {
    return '/medical-records';
  }

  if (type.includes('prescription') || entityType === 'prescription' || prescriptionId) {
    return prescriptionId ? `/medical-records?prescriptionId=${prescriptionId}` : '/medical-records';
  }

  if (type.includes('appointment') || entityType === 'appointment' || appointmentId) {
    return appointmentId ? `/?appointmentId=${appointmentId}` : '/';
  }

  return '/';
}

export const NotificationCenter: React.FC = () => {
  const { notifications, unreadCount, markAsRead } = useNotifications();
  const { isSupported, subscription, subscribeToPush } = usePushNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      markAsRead(notification.id);
    }
    setIsOpen(false);
    const destination = resolvePatientNotificationDestination(notification);
    if (location.pathname + location.search !== destination) {
      navigate(destination);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="View notifications"
        className="relative min-w-[40px] min-h-[40px] rounded-[10px] text-[#627D98] hover:text-[#102A43] hover:bg-[#EAF0F5] flex items-center justify-center transition-colors border-0 bg-transparent cursor-pointer"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[11px] font-bold leading-none text-white bg-[#C2413B] rounded-full tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl overflow-hidden z-50 border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50 flex justify-between items-center">
            <h3 className="text-sm font-semibold text-gray-900">Notifications</h3>
            {isSupported && !subscription && (
              <button 
                type="button"
                onClick={subscribeToPush}
                className="text-xs text-blue-600 hover:text-blue-800 font-medium"
              >
                Enable Push
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-gray-500">
                No notifications yet.
              </div>
            ) : (
              notifications.map((notification) => (
                <div 
                  key={notification.id} 
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') handleNotificationClick(notification);
                  }}
                  className={`px-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer ${!notification.isRead ? 'bg-blue-50/50' : ''}`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className="flex justify-between items-start mb-1">
                    <p className={`text-sm ${!notification.isRead ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                      {notification.title}
                    </p>
                    {!notification.isRead && (
                      <span className="h-2 w-2 bg-blue-600 rounded-full mt-1.5 flex-shrink-0"></span>
                    )}
                  </div>
                  <p className="text-sm text-gray-600">{notification.message}</p>
                  <p className="text-xs text-gray-400 mt-1">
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
