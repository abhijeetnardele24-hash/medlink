import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';

export interface Doctor {
  id: string;
  fullName: string;
  speciality: string;
  facilityName: string | null;
  languagesSpoken: string[];
  bio: string | null;
}

export interface OpenSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  supportedModes: string[];
  status: string;
  doctorId: string;
  doctorName: string;
  doctorSpeciality: string;
  consultationFee?: number;
  facilityName?: string | null;
}

export interface Appointment {
  id: string;
  scheduledAt: string;
  status: string;
  concernCategory: string;
  doctor?: { fullName: string; speciality: string };
}

export const usePatientDashboard = () => {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [openSlots, setOpenSlots] = useState<OpenSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCached, setIsCached] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    const uid = auth?.currentUser?.uid || '';

    const loadCached = async () => {
      if (!uid) return false;
      const [cDocs, cAppts, cSlots] = await Promise.all([
        getCachedRecord<Doctor[]>(uid, 'patient:doctors'),
        getCachedRecord<Appointment[]>(uid, 'patient:appointments'),
        getCachedRecord<OpenSlot[]>(uid, 'patient:openSlots'),
      ]);
      if (!isMounted) return false;
      if (cDocs || cAppts || cSlots) {
        if (cDocs) setDoctors(cDocs.data);
        if (cAppts) setAppointments(cAppts.data);
        if (cSlots) setOpenSlots(cSlots.data);
        setLastSyncedAt(cAppts?.updatedAt || cDocs?.updatedAt || cSlots?.updatedAt || null);
        return true;
      }
      return false;
    };

    const fetchData = async () => {
      const hadCache = await loadCached();
      if (hadCache && isMounted) {
        setIsCached(!navigator.onLine);
        setLoading(false);
      }

      if (!navigator.onLine) {
        if (isMounted) {
          setIsCached(true);
          setLoading(false);
        }
        return;
      }

      try {
        if (!hadCache) setLoading(true);
        const [docRes, apptRes, slotRes] = await Promise.all([
          api.get('/doctors'),
          api.get('/appointments'),
          api.get('/doctors/open-slots').catch(() => ({ data: { data: [] } }))
        ]);
        
        if (isMounted) {
          const docs = docRes.data.data || [];
          const appts = apptRes.data.data || [];
          const slots = slotRes.data.data || [];
          setDoctors(docs);
          setAppointments(appts);
          setOpenSlots(slots);
          setIsCached(false);
          setLastSyncedAt(Date.now());
          setError(null);
          if (uid) {
            await Promise.all([
              setCachedRecord(uid, 'patient:doctors', docs),
              setCachedRecord(uid, 'patient:appointments', appts),
              setCachedRecord(uid, 'patient:openSlots', slots),
            ]).catch(() => {});
          }
        }
      } catch (err: unknown) {
        console.error('Failed to fetch data', err);
        if (isMounted) {
          if (hadCache) {
            setIsCached(true);
          } else {
            setError('Failed to load dashboard data. Please try again.');
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    
    fetchData();
    
    return () => {
      isMounted = false;
    };
  }, []);

  return {
    doctors,
    appointments,
    openSlots,
    loading,
    error,
    isCached,
    lastSyncedAt,
  };
};
