import { useState, useEffect } from 'react';
import { io, Socket } from 'socket.io-client';
import { api, API_ORIGIN } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import { syncManager } from '../lib/sync/SyncManager';

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadataJson?: any;
}

export const useNotifications = () => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const { user } = useAuth();

  useEffect(() => {
    const fetchNotifications = async () => {
      if (!user) return;
      const cached = await getCachedRecord<Notification[]>(user.uid, 'notifications').catch(() => null);
      if (cached) {
        setNotifications(cached.data);
      }
      if (!navigator.onLine) return;
      try {
        const response = await api.get('/notifications');
        setNotifications(response.data);
        await setCachedRecord(user.uid, 'notifications', response.data).catch(() => {});
      } catch (error: any) {
        if (error?.response?.status !== 401 && error?.response?.status !== 403) {
          console.error('Failed to fetch notifications', error);
        }
      }
    };

    fetchNotifications();
  }, [user]);

  useEffect(() => {
    setUnreadCount(notifications.filter(n => !n.isRead).length);
  }, [notifications]);

  useEffect(() => {
    let newSocket: Socket | null = null;
    const initSocket = async () => {
      if (!user) return;
      try {
        const token = await user.getIdToken();
        newSocket = io(API_ORIGIN, {
          auth: { token },
        });

        newSocket.on('notification', (notification: Notification) => {
          setNotifications(prev => [notification, ...prev]);
        });
      } catch (e) {
        // Ignore token errors
      }
    };

    initSocket();

    return () => {
      if (newSocket) newSocket.disconnect();
    };
  }, [user]);

  const markAsRead = async (id: string) => {
    setNotifications(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, isRead: true } : n);
      if (user) setCachedRecord(user.uid, 'notifications', updated).catch(() => {});
      return updated;
    });
    if (!navigator.onLine) {
      await syncManager.enqueueOperation('notification', 'MARK_READ', { notificationId: id });
      return;
    }
    try {
      await api.patch(`/notifications/${id}/read`);
    } catch (error) {
      console.error('Failed to mark notification as read', error);
    }
  };

  return { notifications, unreadCount, markAsRead };
};
