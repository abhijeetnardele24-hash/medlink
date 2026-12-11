import { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import toast from 'react-hot-toast';
import type { Appointment } from '../types';

export const useAppointments = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [unreadMessages, setUnreadMessages] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [isCached, setIsCached] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  const fetchAppointments = useCallback(async (isRefresh = false) => {
    const uid = auth?.currentUser?.uid || '';
    const cachedAppts = uid ? await getCachedRecord<Appointment[]>(uid, 'doctor:appointments').catch(() => null) : null;
    if (cachedAppts && !isRefresh) {
      setAppointments(cachedAppts.data);
      setLastSyncedAt(cachedAppts.updatedAt);
      setLoading(false);
    }

    if (!navigator.onLine) {
      setIsCached(true);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else if (!cachedAppts) setLoading(true);
    setError('');

    try {
      const apptRes = await api.get('/appointments');
      const msgRes = await api.get('/doctors/me/messages/unread');
      if (apptRes.data) {
        const list = apptRes.data.data || [];
        setAppointments(list);
        setIsCached(false);
        setLastSyncedAt(Date.now());
        if (uid) await setCachedRecord(uid, 'doctor:appointments', list).catch(() => {});
      }
      if (msgRes.data) {
        setUnreadMessages(msgRes.data.data || []);
      }
    } catch (err: unknown) {
      console.error(err);
      if (cachedAppts) {
        setIsCached(true);
      } else {
        setError('Failed to fetch data.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { 
    fetchAppointments(); 
  }, [fetchAppointments]);

  const handleAction = async (id: string, action: string, version: number) => {
    try {
      await api.patch(`/appointments/${id}`, { action, version });
      toast.success(`Request ${action}ed successfully.`);
      fetchAppointments(true);
    } catch (err) {
      console.error(err);
      toast.error(`Failed to ${action} appointment.`);
      setError('Failed to update appointment.');
    }
  };

  return {
    appointments,
    unreadMessages,
    loading,
    refreshing,
    error,
    isCached,
    lastSyncedAt,
    fetchAppointments,
    handleAction
  };
};
