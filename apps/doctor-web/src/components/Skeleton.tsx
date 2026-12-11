import React from 'react';

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-[#EAF0F5] rounded-[10px] ${className}`} aria-hidden="true" />
);

export const DashboardSkeleton: React.FC = () => {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock className="h-8 w-44" />
          <SkeletonBlock className="h-4 w-64" />
        </div>
        <div className="flex gap-2.5">
          <SkeletonBlock className="h-11 w-11" />
          <SkeletonBlock className="h-11 w-44" />
        </div>
      </div>

      <SkeletonBlock className="h-32 w-full rounded-[14px]" />

      <div className="bg-white border border-[#D9E2EC] rounded-[12px] p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
        <SkeletonBlock className="h-14 w-full" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#D9E2EC] rounded-[14px] p-6 space-y-4">
          <SkeletonBlock className="h-6 w-40" />
          <SkeletonBlock className="h-20 w-full" />
          <SkeletonBlock className="h-20 w-full" />
          <SkeletonBlock className="h-20 w-full" />
        </div>
        <div className="space-y-6">
          <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-6 space-y-3">
            <SkeletonBlock className="h-6 w-36" />
            <SkeletonBlock className="h-24 w-full" />
            <SkeletonBlock className="h-24 w-full" />
          </div>
        </div>
      </div>
    </div>
  );
};
