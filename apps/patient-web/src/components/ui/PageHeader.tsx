import React from 'react';
import { PageTabs, type TabItem } from './PageTabs';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  tabs?: TabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  backLink?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  tabs,
  activeTab,
  onTabChange,
  backLink,
}) => {
  return (
    <div className="mb-6">
      {backLink && <div className="mb-2">{backLink}</div>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[24px] sm:text-[30px] font-bold text-[#102A43] tracking-[-0.02em] leading-[1.2]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-[14px] sm:text-[15px] text-[#627D98] leading-snug">
              {subtitle}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {actions}
          </div>
        )}
      </div>
      {tabs && activeTab && onTabChange && (
        <div className="mt-4">
          <PageTabs tabs={tabs} activeTab={activeTab} onChange={onTabChange} />
        </div>
      )}
    </div>
  );
};
