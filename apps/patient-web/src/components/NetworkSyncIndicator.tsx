import React, { useState, useEffect, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { syncDb, type OutboxEntry } from '../lib/sync/SyncDB';
import { syncManager } from '../lib/sync/SyncManager';
import { Wifi, WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Trash2, RotateCw } from 'lucide-react';

export const NetworkSyncIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const outboxItems = useLiveQuery(() => syncDb.outbox.toArray(), []) || [];
  const syncingCount = outboxItems.filter(i => i.status === 'syncing').length;
  const failedItems = outboxItems.filter(
    i => i.status === 'failed_conflict' || (i.status === 'failed_error' && (i.retryCount || 0) >= 5)
  );
  const pendingItems = outboxItems.filter(
    i => i.status === 'pending' || (i.status === 'failed_error' && (i.retryCount || 0) < 5)
  );

  const renderStatus = () => {
    if (failedItems.length > 0) {
      return (
        <button
          type="button"
          onClick={() => setIsOpen(o => !o)}
          className="flex items-center gap-1.5 text-red-600 hover:text-red-700 font-semibold bg-red-50 px-2.5 py-1 rounded-full border border-red-200 cursor-pointer"
        >
          <AlertTriangle size={15} /> {failedItems.length} Sync Error
        </button>
      );
    }
    if (syncingCount > 0) {
      return (
        <button
          type="button"
          onClick={() => setIsOpen(o => !o)}
          className="flex items-center gap-1.5 text-blue-600 font-medium bg-transparent border-none cursor-pointer p-0"
        >
          <RefreshCw size={15} className="animate-spin" /> Syncing ({syncingCount})
        </button>
      );
    }
    if (pendingItems.length > 0) {
      return (
        <button
          type="button"
          onClick={() => setIsOpen(o => !o)}
          className="flex items-center gap-1.5 text-amber-600 hover:text-amber-700 font-medium bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 cursor-pointer"
        >
          <RefreshCw size={15} className={isOnline ? 'animate-spin' : ''} /> {pendingItems.length} Pending
        </button>
      );
    }
    return (
      <span className="flex items-center gap-1 text-indigo-600">
        <CheckCircle2 size={15} /> Synced
      </span>
    );
  };

  return (
    <div ref={containerRef} className="relative flex items-center gap-3 text-sm font-medium mr-4">
      {isOnline ? (
        <span className="flex items-center gap-1 text-emerald-600">
          <Wifi size={15} /> <span className="hidden sm:inline">Online</span>
        </span>
      ) : (
        <span className="flex items-center gap-1 text-red-600">
          <WifiOff size={15} /> <span className="hidden sm:inline">Offline</span>
        </span>
      )}

      {renderStatus()}

      {isOpen && outboxItems.length > 0 && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-gray-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
              Sync Queue ({outboxItems.length})
            </span>
            {failedItems.length > 0 && (
              <button
                type="button"
                onClick={() => syncManager.retryAllFailed()}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1"
              >
                <RotateCw size={12} /> Retry All
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
            {outboxItems.map((item: OutboxEntry) => (
              <div key={item.id} className="p-3 text-xs">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-semibold text-gray-900 capitalize">
                    {item.entityType} ({item.action.toLowerCase()})
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {new Date(item.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                {item.error && (
                  <p className="text-red-600 bg-red-50 rounded px-2 py-1 mb-2 break-words">
                    {item.error}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => syncManager.retryItem(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-medium"
                  >
                    <RotateCw size={12} /> Retry
                  </button>
                  <button
                    type="button"
                    onClick={() => syncManager.dismissItem(item.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-600 font-medium"
                    title="Discard this failed sync operation"
                  >
                    <Trash2 size={12} /> Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
