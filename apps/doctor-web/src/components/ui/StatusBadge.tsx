import React from 'react';
import { CheckCircle2, Clock, AlertCircle, XCircle, ShieldCheck, Info } from 'lucide-react';

export type BadgeTone =
  | 'confirmed'
  | 'available'
  | 'verified'
  | 'requested'
  | 'pending'
  | 'warning'
  | 'completed'
  | 'info'
  | 'cancelled'
  | 'urgent'
  | 'danger'
  | 'neutral';

interface StatusBadgeProps {
  tone?: BadgeTone;
  label: string;
  showIcon?: boolean;
  className?: string;
}

const toneMap: Record<BadgeTone, { bg: string; text: string; border: string; icon: React.ReactNode }> = {
  confirmed: {
    bg: 'bg-[#E6F4F2]',
    text: 'text-[#0B6E64]',
    border: 'border-[#B2DFDA]',
    icon: <CheckCircle2 size={13} aria-hidden="true" />,
  },
  available: {
    bg: 'bg-[#E7F5F0]',
    text: 'text-[#126B55]',
    border: 'border-[#B7E1D4]',
    icon: <CheckCircle2 size={13} aria-hidden="true" />,
  },
  verified: {
    bg: 'bg-[#E6F4F2]',
    text: 'text-[#0B6E64]',
    border: 'border-[#B2DFDA]',
    icon: <ShieldCheck size={13} aria-hidden="true" />,
  },
  requested: {
    bg: 'bg-[#FEF6E7]',
    text: 'text-[#9A5B00]',
    border: 'border-[#F5D69B]',
    icon: <Clock size={13} aria-hidden="true" />,
  },
  pending: {
    bg: 'bg-[#FEF6E7]',
    text: 'text-[#9A5B00]',
    border: 'border-[#F5D69B]',
    icon: <Clock size={13} aria-hidden="true" />,
  },
  warning: {
    bg: 'bg-[#FEF6E7]',
    text: 'text-[#9A5B00]',
    border: 'border-[#F5D69B]',
    icon: <AlertCircle size={13} aria-hidden="true" />,
  },
  completed: {
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    icon: <CheckCircle2 size={13} aria-hidden="true" />,
  },
  info: {
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    icon: <Info size={13} aria-hidden="true" />,
  },
  cancelled: {
    bg: 'bg-[#FCECEA]',
    text: 'text-[#A3332E]',
    border: 'border-[#F2B8B5]',
    icon: <XCircle size={13} aria-hidden="true" />,
  },
  urgent: {
    bg: 'bg-[#FCECEA]',
    text: 'text-[#A3332E]',
    border: 'border-[#F2B8B5]',
    icon: <AlertCircle size={13} aria-hidden="true" />,
  },
  danger: {
    bg: 'bg-[#FCECEA]',
    text: 'text-[#A3332E]',
    border: 'border-[#F2B8B5]',
    icon: <AlertCircle size={13} aria-hidden="true" />,
  },
  neutral: {
    bg: 'bg-[#EAF0F5]',
    text: 'text-[#334E68]',
    border: 'border-[#D9E2EC]',
    icon: <span className="w-1.5 h-1.5 rounded-full bg-[#627D98]" aria-hidden="true" />,
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  label,
  showIcon = true,
  className = '',
}) => {
  const style = toneMap[tone] || toneMap.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] border text-[13px] font-medium leading-5 whitespace-nowrap ${style.bg} ${style.text} ${style.border} ${className}`}
    >
      {showIcon && style.icon}
      <span>{label}</span>
    </span>
  );
};
