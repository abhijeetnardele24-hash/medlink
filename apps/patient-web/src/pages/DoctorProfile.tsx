import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { syncManager } from '../lib/sync/SyncManager';
import {
  MapPin,
  Clock,
  ArrowLeft,
  CalendarPlus,
  Languages,
  AlertCircle,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  StatusBadge,
  InlineAlert,
  EmptyState,
  FormField,
} from '../components/ui';
import { formatDoctorName, getInitials } from '../lib/formatters';

interface Doctor {
  id: string;
  fullName: string;
  speciality: string;
  facilityName: string | null;
  languagesSpoken: string[];
  consultationFee: number;
  bio: string | null;
}

interface Slot {
  id: string;
  startsAt: string;
  endsAt: string;
  supportedModes: string[];
  status: string;
}

export const DoctorProfile: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSlot, setSelectedSlot] = useState<string>(searchParams.get('slotId') || '');
  const [concern, setConcern] = useState('general_consultation');
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const docRes = await api.get(`/doctors/${id}`);
        setDoctor(docRes.data);

        const slotRes = await api.get(`/doctors/${id}/availability`);
        const availableSlots = slotRes.data.data || [];
        setSlots(availableSlots);

        const slotParam = searchParams.get('slotId');
        if (slotParam && availableSlots.some((s: any) => s.id === slotParam)) {
          setSelectedSlot(slotParam);
        } else if (availableSlots.length > 0) {
          setSelectedSlot(availableSlots[0].id);
        }
      } catch (err) {
        console.error('Failed to fetch doctor', err);
        setError('Failed to load doctor profile. They might not be verified yet.');
      } finally {
        setLoading(false);
      }
    };

    if (id) fetchData();
  }, [id, searchParams]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setError('Please select a time slot.');
      return;
    }

    setBooking(true);
    setError('');

    try {
      const slot = slots.find((s: Slot) => s.id === selectedSlot);
      const payload = {
        doctorId: id,
        slotId: selectedSlot,
        scheduledAt: slot?.startsAt,
        concernCategory: concern,
        preferredMode: 'video',
      };

      if (!navigator.onLine) {
        await syncManager.enqueueOperation('appointment', 'CREATE', payload);
        setBookingSuccess(true);
        setTimeout(() => navigate('/'), 1800);
        return;
      }

      const apptRes = await api.post('/appointments', payload);
      const appointmentId = apptRes.data.id;

      await api.post(`/appointments/${appointmentId}/mock-payment`);
      setBookingSuccess(true);
      setTimeout(() => navigate('/'), 1500);
    } catch (err: any) {
      console.error(err);
      setError(
        err.response?.data?.message || err.response?.data?.error || 'Failed to book appointment.'
      );
      setBooking(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 bg-[#EAF0F5] rounded animate-pulse" />
        <div className="h-44 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
        <div className="h-64 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
      </div>
    );
  }

  if (error && !doctor) {
    return (
      <EmptyState
        icon={<AlertCircle size={22} />}
        title="Clinician unavailable"
        description={error}
        action={
          <Button variant="secondary" onClick={() => navigate(-1)} icon={<ArrowLeft size={16} />}>
            {t('common.back', 'Go Back')}
          </Button>
        }
      />
    );
  }

  return (
    <div className="fade-in space-y-6 max-w-5xl">
      <PageHeader
        backLink={
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#627D98] hover:text-[#102A43] bg-transparent border-0 cursor-pointer"
          >
            <ArrowLeft size={15} /> {t('common.back', 'Back')}
          </button>
        }
        title={formatDoctorName(doctor?.fullName)}
        subtitle={`${doctor?.speciality || 'Specialist'} · ${doctor?.facilityName || 'Independent Practice'}`}
        actions={<StatusBadge tone="verified" label="Verified Clinician" />}
      />

      {bookingSuccess && (
        <InlineAlert tone="success" title="Appointment Confirmed">
          Your consultation is booked. Redirecting you to your patient home...
        </InlineAlert>
      )}

      {error && <InlineAlert tone="danger">{error}</InlineAlert>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Clinician Profile */}
        <section className="lg:col-span-5 bg-white border border-[#D9E2EC] rounded-[14px] p-6 space-y-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-[12px] bg-[#102A43] text-white font-semibold text-[18px] flex items-center justify-center shrink-0">
              {getInitials(doctor?.fullName)}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] text-[#627D98]">{t('booking.consultationFee', 'Consultation Fee')}</div>
              <div className="text-[24px] font-bold text-[#102A43] tabular-nums">
                ₹{doctor?.consultationFee || 0}
              </div>
            </div>
          </div>

          <div className="space-y-2 text-[14px] text-[#334E68] pt-4 border-t border-[#D9E2EC]">
            <div className="flex items-center gap-2">
              <MapPin size={15} className="text-[#627D98] shrink-0" aria-hidden="true" />
              <span>{doctor?.facilityName || 'Independent Practice'}</span>
            </div>
            {doctor?.languagesSpoken && doctor.languagesSpoken.length > 0 && (
              <div className="flex items-center gap-2">
                <Languages size={15} className="text-[#627D98] shrink-0" aria-hidden="true" />
                <span>{doctor.languagesSpoken.join(', ')}</span>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[#D9E2EC]">
            <h2 className="text-[14px] font-semibold text-[#102A43] mb-1.5">
              {t('booking.about', 'About')}
            </h2>
            <p className="text-[14px] text-[#334E68] leading-relaxed">
              {doctor?.bio || 'Verified medical professional providing consultations on MedLink.'}
            </p>
          </div>
        </section>

        {/* Right: Booking Form */}
        <section className="lg:col-span-7 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D9E2EC]">
            <h2 className="text-[17px] font-semibold text-[#102A43] flex items-center gap-2">
              <CalendarPlus size={18} className="text-[#2563EB]" aria-hidden="true" />
              {t('booking.bookAppointment', 'Schedule Consultation')}
            </h2>
          </div>

          <form onSubmit={handleBook} className="p-6 space-y-5">
            <FormField label={t('booking.selectReason', 'Reason for visit')} htmlFor="booking-concern" required>
              <select
                id="booking-concern"
                className="input-field"
                value={concern}
                onChange={(e) => setConcern(e.target.value)}
                required
              >
                <option value="general_consultation">General Consultation</option>
                <option value="follow_up">Follow-up</option>
                <option value="prescription_renewal">Prescription Renewal</option>
                <option value="second_opinion">Second Opinion</option>
                <option value="urgent_care">Urgent Care</option>
              </select>
            </FormField>

            <div>
              <div className="text-[14px] font-semibold text-[#102A43] mb-2">
                {t('booking.availableTimeSlots', 'Available Time Slots')}
              </div>

              {slots.length === 0 ? (
                <div className="p-6 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC] text-center text-[14px] text-[#627D98]">
                  {t('booking.noSlots', 'No open slots currently published. Please check back later.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {slots.map((slot: Slot) => {
                    const isSelected = selectedSlot === slot.id;
                    const dateObj = new Date(slot.startsAt);
                    return (
                      <button
                        type="button"
                        key={slot.id}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSlot(slot.id)}
                        className={`p-3.5 rounded-[10px] border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#2563EB] bg-[#EFF6FF] ring-1 ring-[#2563EB]'
                            : 'border-[#D9E2EC] bg-white hover:bg-[#F4F7FA]'
                        }`}
                      >
                        <div
                          className={`text-[14px] font-semibold tabular-nums ${
                            isSelected ? 'text-[#2563EB]' : 'text-[#102A43]'
                          }`}
                        >
                          {dateObj.toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </div>
                        <div className="flex items-center gap-1.5 text-[13px] text-[#627D98] tabular-nums mt-0.5">
                          <Clock size={13} aria-hidden="true" />
                          <span>
                            {dateObj.toLocaleTimeString(undefined, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={booking}
                disabled={!selectedSlot}
              >
                {t('booking.confirmBooking', 'Confirm Appointment')}
              </Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};
export default DoctorProfile;
