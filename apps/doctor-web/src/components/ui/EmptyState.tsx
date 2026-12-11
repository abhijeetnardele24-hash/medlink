import React from 'react';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
}) => {
  return (
    <div
      className={`bg-white border border-[#D9E2EC] rounded-[12px] flex flex-col items-center justify-center text-center ${
        compact ? 'px-5 py-8' : 'px-6 py-12'
      }`}
    >
      <div className="w-11 h-11 rounded-[10px] bg-[#EAF0F5] text-[#627D98] flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-[16px] font-semibold text-[#102A43]">{title}</h3>
      <p className="mt-1 text-[14px] text-[#627D98] max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
