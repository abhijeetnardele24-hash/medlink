import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

interface InlineAlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

const styles: Record<AlertTone, { wrap: string; iconColor: string; icon: React.ReactNode }> = {
  info: {
    wrap: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]',
    iconColor: 'text-[#2563EB]',
    icon: <Info size={18} aria-hidden="true" />,
  },
  success: {
    wrap: 'bg-[#E7F5F0] border-[#B7E1D4] text-[#0E5443]',
    iconColor: 'text-[#16866A]',
    icon: <CheckCircle2 size={18} aria-hidden="true" />,
  },
  warning: {
    wrap: 'bg-[#FEF6E7] border-[#F5D69B] text-[#7A4700]',
    iconColor: 'text-[#C77800]',
    icon: <AlertTriangle size={18} aria-hidden="true" />,
  },
  danger: {
    wrap: 'bg-[#FCECEA] border-[#F2B8B5] text-[#8A2622]',
    iconColor: 'text-[#C2413B]',
    icon: <AlertCircle size={18} aria-hidden="true" />,
  },
};

export const InlineAlert: React.FC<InlineAlertProps> = ({
  tone = 'info',
  title,
  children,
  action,
  className = '',
}) => {
  const s = styles[tone];
  return (
    <div
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={`rounded-[10px] border px-4 py-3 text-[14px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${s.wrap} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <span className={`shrink-0 mt-0.5 ${s.iconColor}`}>{s.icon}</span>
        <div className="min-w-0">
          {title && <div className="font-semibold text-[14px] mb-0.5">{title}</div>}
          <div className="leading-snug">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};
