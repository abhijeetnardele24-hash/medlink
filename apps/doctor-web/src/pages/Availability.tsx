import type { FormEvent } from 'react';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  Plus,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  PageHeader,
  Button,
  StatusBadge,
  InlineAlert,
  EmptyState,
  FormField,
} from '../components/ui';
import { SkeletonBlock } from '../components/Skeleton';

interface Slot {
  id: string;
  doctorId: string;
  startsAt: string;
  endsAt: string;
  supportedModes: string[];
  status: 'available' | 'booked' | 'blocked';
  createdAt: string;
}

export const Availability: React.FC = () => {
  const [date, setDate] = useState<string>('');
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('17:00');
  const [slotDuration, setSlotDuration] = useState<number>(30);
  const [splitSlots, setSplitSlots] = useState<boolean>(true);
  const [selectedModes, setSelectedModes] = useState<string[]>([
    'video',
    'audio',
    'async_chat',
  ]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' | '' }>({
    text: '',
    type: '',
  });

  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchMySlots = async () => {
    setLoadingSlots(true);
    try {
      const res = await api.get('/doctors/me/availability');
      setSlots(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch availability slots', err);
    } finally {
      setLoadingSlots(false);
    }
  };

  useEffect(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    setDate(`${yyyy}-${mm}-${dd}`);
    fetchMySlots();
  }, []);

  const handleToggleMode = (mode: string) => {
    if (selectedModes.includes(mode)) {
      if (selectedModes.length === 1) return;
      setSelectedModes(selectedModes.filter((m) => m !== mode));
    } else {
      setSelectedModes([...selectedModes, mode]);
    }
  };

  const upcomingSlots = useMemo(
    () =>
      slots
        .filter((s) => new Date(s.startsAt) >= new Date(Date.now() - 3600000))
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()),
    [slots]
  );

  // Validation & overlap check
  const validationInfo = useMemo(() => {
    if (!date || !startTime || !endTime) return { valid: false, error: 'Select date and time range.', count: 0, hasOverlap: false };
    const start = new Date(`${date}T${startTime}:00`);
    const end = new Date(`${date}T${endTime}:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return { valid: false, error: 'Invalid date or time.', count: 0, hasOverlap: false };
    }
    if (end <= start) {
      return { valid: false, error: 'End time must be after start time.', count: 0, hasOverlap: false };
    }
    const diffMins = (end.getTime() - start.getTime()) / 60000;
    const count = splitSlots ? Math.floor(diffMins / slotDuration) : 1;
    if (count < 1) {
      return {
        valid: false,
        error: `Window (${diffMins} mins) is shorter than ${slotDuration}-minute slot duration.`,
        count: 0,
        hasOverlap: false,
      };
    }
    const hasOverlap = upcomingSlots.some((s) => {
      const sStart = new Date(s.startsAt).getTime();
      const sEnd = new Date(s.endsAt).getTime();
      return start.getTime() < sEnd && end.getTime() > sStart;
    });
    return { valid: true, error: '', count, hasOverlap };
  }, [date, startTime, endTime, splitSlots, slotDuration, upcomingSlots]);

  // Group slots by day for the schedule view
  const groupedSlots = useMemo(() => {
    const groups = new Map<string, Slot[]>();
    for (const s of upcomingSlots) {
      const dayKey = new Date(s.startsAt).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      });
      const list = groups.get(dayKey) || [];
      list.push(s);
      groups.set(dayKey, list);
    }
    return Array.from(groups.entries());
  }, [upcomingSlots]);

  const handleGenerateSlots = async (e: FormEvent) => {
    e.preventDefault();
    if (!validationInfo.valid) {
      setMessage({ text: validationInfo.error, type: 'error' });
      return;
    }

    setLoading(true);
    setMessage({ text: '', type: '' });

    try {
      const startDateTime = new Date(`${date}T${startTime}:00`);
      const endDateTime = new Date(`${date}T${endTime}:00`);

      if (splitSlots) {
        let current = new Date(startDateTime);
        const slotPromises = [];
        let count = 0;

        while (current.getTime() + slotDuration * 60000 <= endDateTime.getTime()) {
          const next = new Date(current.getTime() + slotDuration * 60000);
          slotPromises.push(
            api.post('/doctors/me/availability', {
              startsAt: current.toISOString(),
              endsAt: next.toISOString(),
              supportedModes: selectedModes,
            })
          );
          current = next;
          count++;
        }

        await Promise.all(slotPromises);
        setMessage({
          text: `Published ${count} consultation slot${count === 1 ? '' : 's'} (${slotDuration} min each) for ${date}.`,
          type: 'success',
        });
      } else {
        await api.post('/doctors/me/availability', {
          startsAt: startDateTime.toISOString(),
          endsAt: endDateTime.toISOString(),
          supportedModes: selectedModes,
        });

        setMessage({
          text: `Published open consultation window for ${date} (${startTime}–${endTime}).`,
          type: 'success',
        });
      }

      await fetchMySlots();
    } catch (err: any) {
      setMessage({
        text: err.response?.data?.error || err.message || 'Failed to generate availability slots.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSlot = async (slotId: string) => {
    if (!window.confirm('Remove this open slot from your schedule?')) return;
    setDeletingId(slotId);
    try {
      await api.delete(`/doctors/me/availability/${slotId}`);
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
    } catch (err: any) {
      setMessage({
        text: err.response?.data?.error || 'Failed to remove slot. Please try again.',
        type: 'error',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="Schedule & Availability"
        subtitle="Configure working hours, slot duration, and consultation modes for patient booking"
        actions={
          <Button
            variant="secondary"
            onClick={fetchMySlots}
            loading={loadingSlots}
            icon={<RefreshCw size={15} />}
          >
            Refresh Slots
          </Button>
        }
      />

      {message.text && (
        <InlineAlert tone={message.type === 'error' ? 'danger' : 'success'}>
          {message.text}
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Working Hours & Slot Generator */}
        <form
          onSubmit={handleGenerateSlots}
          className="lg:col-span-5 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC]">
            <h2 className="text-[16px] font-semibold text-[#102A43]">
              Publish Working Hours
            </h2>
            <p className="text-[13px] text-[#627D98]">
              Generate bookable consultation slots for a specific date
            </p>
          </div>

          <div className="p-5 space-y-5">
            <FormField label="Working Date" htmlFor="avail-date" required>
              <input
                id="avail-date"
                type="date"
                className="input-field tabular-nums"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Start Time" htmlFor="avail-start" required>
                <input
                  id="avail-start"
                  type="time"
                  className="input-field tabular-nums"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="End Time" htmlFor="avail-end" required>
                <input
                  id="avail-end"
                  type="time"
                  className="input-field tabular-nums"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </FormField>
            </div>

            {!validationInfo.valid && validationInfo.error && (
              <InlineAlert tone="danger">{validationInfo.error}</InlineAlert>
            )}

            {validationInfo.valid && validationInfo.hasOverlap && (
              <InlineAlert tone="warning">
                Part of this time range overlaps with already published slots on this date.
              </InlineAlert>
            )}

            {/* Slot Split & Duration */}
            <div className="p-4 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC] space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-[14px] font-semibold text-[#102A43]">
                    Auto-split into fixed slots
                  </div>
                  <div className="text-[12px] text-[#627D98]">
                    Divide the working window into individual appointments
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={splitSlots}
                  onChange={(e) => setSplitSlots(e.target.checked)}
                  className="w-5 h-5 accent-[#2563EB] cursor-pointer"
                />
              </label>

              {splitSlots && (
                <div>
                  <div className="text-[13px] font-medium text-[#334E68] mb-2">
                    Slot duration
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[15, 30, 45].map((mins) => {
                      const active = slotDuration === mins;
                      return (
                        <button
                          type="button"
                          key={mins}
                          onClick={() => setSlotDuration(mins)}
                          className={`min-h-[40px] rounded-[8px] border text-[13px] font-semibold tabular-nums transition-colors ${
                            active
                              ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                              : 'bg-white border-[#D9E2EC] text-[#334E68] hover:bg-[#EAF0F5]'
                          }`}
                        >
                          {mins} min
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Supported Modes */}
            <div>
              <div className="text-[14px] font-semibold text-[#102A43] mb-2">
                Consultation Modes
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'video', label: 'Video Call' },
                  { id: 'audio', label: 'Audio Call' },
                  { id: 'async_chat', label: 'Async Chat' },
                ].map((m) => {
                  const active = selectedModes.includes(m.id);
                  return (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => handleToggleMode(m.id)}
                      aria-pressed={active}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-[8px] border text-[13px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#E6F4F2] border-[#0F8F83] text-[#0B6E64]'
                          : 'bg-white border-[#D9E2EC] text-[#627D98] hover:bg-[#EAF0F5]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sticky / Clear Action Footer */}
          <div className="px-5 py-4 bg-[#F4F7FA] border-t border-[#D9E2EC] flex items-center justify-between gap-3">
            <span className="text-[13px] text-[#627D98] tabular-nums">
              {validationInfo.valid
                ? `${validationInfo.count} slot${validationInfo.count === 1 ? '' : 's'} ready`
                : 'Check time range'}
            </span>
            <Button
              type="submit"
              variant="primary"
              loading={loading}
              disabled={!validationInfo.valid}
              icon={<Plus size={16} />}
            >
              Publish Slots
            </Button>
          </div>
        </form>

        {/* Right: Chronological Day-by-Day Schedule */}
        <section
          aria-labelledby="published-slots-heading"
          className="lg:col-span-7 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC] flex items-center justify-between gap-3">
            <div>
              <h2 id="published-slots-heading" className="text-[16px] font-semibold text-[#102A43]">
                Published Schedule
              </h2>
              <p className="text-[13px] text-[#627D98] tabular-nums">
                {upcomingSlots.length} upcoming slot{upcomingSlots.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {loadingSlots ? (
            <div className="p-5 space-y-3">
              <SkeletonBlock className="h-14 w-full" />
              <SkeletonBlock className="h-14 w-full" />
              <SkeletonBlock className="h-14 w-full" />
            </div>
          ) : groupedSlots.length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                icon={<CalendarIcon size={22} />}
                title="No upcoming slots published"
                description="Use the schedule editor on the left to open consultation hours for patients."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#D9E2EC] max-h-[640px] overflow-y-auto">
              {groupedSlots.map(([dayLabel, daySlots]) => (
                <div key={dayLabel} className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[14px] font-semibold text-[#102A43]">{dayLabel}</h3>
                    <span className="text-[12px] text-[#627D98] tabular-nums">
                      {daySlots.length} slot{daySlots.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {daySlots.map((slot) => {
                      const startDate = new Date(slot.startsAt);
                      const endDate = new Date(slot.endsAt);
                      const isBooked = slot.status === 'booked';
                      return (
                        <div
                          key={slot.id}
                          className={`px-3.5 py-2.5 rounded-[10px] border flex items-center justify-between gap-2 ${
                            isBooked
                              ? 'bg-[#F4F7FA] border-[#D9E2EC]'
                              : 'bg-white border-[#D9E2EC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#102A43] tabular-nums">
                              <Clock size={14} className="text-[#627D98] shrink-0" aria-hidden="true" />
                              <span>
                                {startDate.toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}{' '}
                                –{' '}
                                {endDate.toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <div className="mt-1">
                              <StatusBadge
                                tone={isBooked ? 'info' : 'available'}
                                label={isBooked ? 'Booked' : 'Available'}
                              />
                            </div>
                          </div>

                          {!isBooked && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              disabled={deletingId === slot.id}
                              aria-label="Remove slot"
                              title="Remove slot"
                              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[8px] text-[#627D98] hover:text-[#C2413B] hover:bg-[#FCECEA] transition-colors bg-transparent border-0 cursor-pointer"
                            >
                              {deletingId === slot.id ? (
                                <div className="spinner w-4 h-4" />
                              ) : (
                                <Trash2 size={16} />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
export default Availability;
