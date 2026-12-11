import React from 'react';

export interface MetricItem {
  id: string;
  label: string;
  value: number | string;
  hint?: string;
  tone?: 'neutral' | 'blue' | 'teal' | 'amber' | 'red';
  onClick?: () => void;
}

interface MetricStripProps {
  items: MetricItem[];
  className?: string;
}

const dotColor: Record<NonNullable<MetricItem['tone']>, string> = {
  neutral: 'bg-[#627D98]',
  blue: 'bg-[#2563EB]',
  teal: 'bg-[#0F8F83]',
  amber: 'bg-[#C77800]',
  red: 'bg-[#C2413B]',
};

export const MetricStrip: React.FC<MetricStripProps> = ({ items, className = '' }) => {
  return (
    <div
      className={`bg-white border border-[#D9E2EC] rounded-[12px] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#D9E2EC] ${className}`}
    >
      {items.map((item, idx) => {
        const Wrapper = item.onClick ? 'button' : 'div';
        const borderRightMobile = idx % 2 === 0 ? 'border-r lg:border-r-0 border-[#D9E2EC]' : '';
        return (
          <Wrapper
            key={item.id}
            {...(item.onClick ? { type: 'button' as const, onClick: item.onClick } : {})}
            className={`px-4 py-3.5 text-left flex flex-col justify-between gap-1 ${borderRightMobile} ${
              item.onClick
                ? 'hover:bg-[#F4F7FA] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-inset'
                : ''
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${dotColor[item.tone || 'neutral']}`}
                aria-hidden="true"
              />
              <span className="text-[13px] font-medium text-[#627D98] truncate">
                {item.label}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[22px] sm:text-[24px] font-bold text-[#102A43] tabular-nums leading-tight">
                {item.value}
              </span>
              {item.hint && (
                <span className="text-[13px] text-[#627D98] truncate tabular-nums">
                  {item.hint}
                </span>
              )}
            </div>
          </Wrapper>
        );
      })}
    </div>
  );
};
