import React from 'react';

interface MedLinkLogoProps {
  subtitle?: string;
  compact?: boolean;
  variant?: 'doctor' | 'patient';
}

export const MedLinkLogo: React.FC<MedLinkLogoProps> = ({
  subtitle,
  compact = false,
  variant = 'patient',
}) => {
  const gradId = `medlink-grad-${variant}`;
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_2px_6px_rgba(37,99,235,0.22)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={variant === 'doctor' ? '#102A43' : '#2563EB'} />
            <stop offset="100%" stopColor={variant === 'doctor' ? '#1E3A8A' : '#0F8F83'} />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill={`url(#${gradId})`} />
        {/* Medical Cross */}
        <rect x="15.5" y="8.5" width="5" height="19" rx="2" fill="white" fillOpacity="0.95" />
        <rect x="8.5" y="15.5" width="19" height="5" rx="2" fill="white" fillOpacity="0.95" />
        {/* Clinical Link / Pulse Node */}
        <circle cx="26.5" cy="9.5" r="3" fill="#0F8F83" stroke="white" strokeWidth="1.5" />
      </svg>

      {!compact && (
        <div className="min-w-0">
          <div className="text-[17px] font-bold text-[#102A43] tracking-[-0.025em] leading-none flex items-center gap-1">
            <span>Med</span>
            <span className="text-[#2563EB]">Link</span>
          </div>
          {subtitle && (
            <div className="text-[11px] font-semibold text-[#0F8F83] tracking-[0.02em] uppercase mt-1 leading-none">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
