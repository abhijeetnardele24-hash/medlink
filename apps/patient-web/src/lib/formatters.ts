export function formatDoctorName(rawName?: string | null): string {
  if (!rawName) return 'Doctor';
  const cleaned = rawName.replace(/^(Dr\.?\s*)+/i, '').trim();
  return cleaned ? `Dr. ${cleaned}` : 'Doctor';
}

export function formatPersonName(displayName?: string | null, email?: string | null, fallback = 'Patient'): string {
  const cleanDisplay = (displayName || '').trim();
  if (cleanDisplay) return cleanDisplay;
  if (email) {
    const local = email.split('@')[0] || '';
    const words = local
      .replace(/[._-]+/g, ' ')
      .replace(/\d+/g, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    if (words.length > 0) return words.join(' ');
  }
  return fallback;
}

export function getInitials(name?: string | null): string {
  if (!name) return 'PT';
  const cleaned = name.replace(/^(Dr\.?\s*)+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatCountdown(isoDate: string): string {
  const target = new Date(isoDate).getTime();
  const now = Date.now();
  const diffMs = target - now;
  if (Number.isNaN(target)) return '';
  if (diffMs <= 0) {
    const minsAgo = Math.abs(Math.round(diffMs / 60000));
    if (minsAgo < 15) return 'Starting now';
    return 'In progress';
  }
  const totalMins = Math.round(diffMs / 60000);
  if (totalMins < 60) return `In ${totalMins} min${totalMins === 1 ? '' : 's'}`;
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
  const days = Math.round(hours / 24);
  return `In ${days} day${days === 1 ? '' : 's'}`;
}

export function formatConcern(concern?: string | null): string {
  if (!concern) return 'General consultation';
  return concern
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

const ACTIVE_GRACE_MS = 60 * 60 * 1000; // 60 minutes

export function isSameDay(isoDate: string, ref: Date = new Date()): boolean {
  const d = new Date(isoDate);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

export type AppointmentBucket = 'live' | 'upcoming' | 'requested' | 'past_unclosed' | 'historical';

export function classifyAppointment(
  scheduledAt: string,
  status: string,
  nowMs: number = Date.now()
): AppointmentBucket {
  const ts = new Date(scheduledAt).getTime();
  if (status === 'completed' || status === 'cancelled' || status === 'rejected') {
    return 'historical';
  }
  if (Number.isNaN(ts) || ts < nowMs - ACTIVE_GRACE_MS) {
    return 'past_unclosed';
  }
  if (status === 'requested') {
    return 'requested';
  }
  if ((status === 'confirmed' || status === 'in_progress') && ts <= nowMs + 15 * 60 * 1000) {
    return 'live';
  }
  return 'upcoming';
}
