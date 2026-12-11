import React from 'react';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
}

interface PageTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
}

export const PageTabs: React.FC<PageTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Page sections',
}) => {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-1 border-b border-[#D9E2EC] overflow-x-auto no-scrollbar"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`relative min-h-[44px] px-4 py-2.5 text-[14px] whitespace-nowrap transition-colors duration-150 bg-transparent border-0 border-b-2 rounded-none -mb-px flex items-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-inset ${
              isActive
                ? 'border-[#2563EB] text-[#2563EB] font-semibold'
                : 'border-transparent text-[#627D98] hover:text-[#102A43] font-medium'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`tabular-nums text-[12px] px-1.5 py-0.5 rounded-[6px] font-semibold ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#2563EB]'
                    : 'bg-[#EAF0F5] text-[#334E68]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
