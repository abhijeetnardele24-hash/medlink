import Dexie, { type Table } from 'dexie';

export interface OutboxEntry {
  id: string; // Idempotency key
  userId?: string; // Firebase UID of the owning account
  entityType: string;
  action: string;
  payload: any;
  timestamp: number;
  status: 'pending' | 'syncing' | 'failed_conflict' | 'failed_error';
  retryCount: number;
  error?: string;
}

export interface CachedMessage {
  id: string; // Real ID or temporary pending ID
  userId?: string;
  encounterId: string;
  senderId: string;
  body: string;
  createdAt: number;
  syncStatus: 'synced' | 'pending_push';
}

export interface CachedRecord<T = any> {
  key: string; // `${userId}:${resource}`
  userId: string;
  data: T;
  updatedAt: number;
}

export class MedLinkSyncDB extends Dexie {
  outbox!: Table<OutboxEntry, string>;
  messages_cache!: Table<CachedMessage, string>;
  kv_cache!: Table<CachedRecord, string>;

  constructor() {
    super('MedLinkSyncDB');
    this.version(1).stores({
      outbox: 'id, entityType, status, timestamp',
      messages_cache: 'id, encounterId, createdAt, syncStatus'
    });
    this.version(2).stores({
      outbox: 'id, userId, entityType, status, timestamp',
      messages_cache: 'id, userId, encounterId, createdAt, syncStatus',
      kv_cache: 'key, userId, updatedAt'
    });
  }
}

export const syncDb = new MedLinkSyncDB();

export async function setCachedRecord<T>(userId: string, resource: string, data: T): Promise<void> {
  if (!userId) return;
  await syncDb.kv_cache.put({
    key: `${userId}:${resource}`,
    userId,
    data,
    updatedAt: Date.now(),
  });
}

export async function getCachedRecord<T>(userId: string, resource: string): Promise<{ data: T; updatedAt: number } | null> {
  if (!userId) return null;
  const row = await syncDb.kv_cache.get(`${userId}:${resource}`);
  return row ? { data: row.data as T, updatedAt: row.updatedAt } : null;
}

export async function clearReadCachesForUser(userId?: string): Promise<void> {
  if (!userId) return;
  await syncDb.kv_cache.where('userId').equals(userId).delete();
  await syncDb.messages_cache.where('userId').equals(userId).delete();
}
