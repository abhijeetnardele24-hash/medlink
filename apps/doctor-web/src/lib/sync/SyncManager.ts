import { syncDb } from './SyncDB';
import { api } from '../api';

class SyncManager {
  private isSyncing = false;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.sync());
      // Interval sync every 30s as a fallback
      setInterval(() => this.sync(), 30000);
    }
  }

  /**
   * Enqueues a message for offline sending.
   */
  async enqueueMessage(encounterId: string, senderId: string, body: string) {
    const id = crypto.randomUUID();
    const now = Date.now();

    // 1. Write to cache for optimistic UI
    await syncDb.messages_cache.put({
      id,
      encounterId,
      senderId,
      body,
      createdAt: now,
      syncStatus: 'pending_push'
    });

    // 2. Write to outbox
    await syncDb.outbox.put({
      id,
      entityType: 'message',
      action: 'CREATE',
      payload: { encounterId, body },
      timestamp: now,
      status: 'pending',
      retryCount: 0
    });

    // 3. Trigger background sync
    this.sync();
  }

  /**
   * Enqueues a generic operation for offline sending.
   */
  async enqueueOperation(entityType: string, action: string, payload: any) {
    const id = crypto.randomUUID();
    const now = Date.now();

    // Write to outbox
    await syncDb.outbox.put({
      id,
      entityType,
      action,
      payload,
      timestamp: now,
      status: 'pending',
      retryCount: 0
    });

    // Trigger background sync
    this.sync();
  }

  /**
   * Syncs the outbox with the server.
   */
  async sync(encounterIds: string[] = []) {
    if (this.isSyncing || !navigator.onLine) return;
    this.isSyncing = true;

    try {
      await this.pushOutbox();
      if (encounterIds.length > 0) {
        await this.pullChanges(encounterIds);
      }
    } finally {
      this.isSyncing = false;
    }
  }

  private async pullChanges(encounterIds: string[]) {
    try {
      const cursor = localStorage.getItem('medlink_sync_cursor') || '0';
      const res = await api.get(`/sync/pull?cursor=${cursor}&encounterIds=${encounterIds.join(',')}`);
      
      const newMessages = res.data.data.messages || [];
      const nextCursor = res.data.nextCursor;

      if (newMessages.length > 0) {
        // Map backend messages to CachedMessage shape
        const toCache = newMessages.map((msg: any) => ({
          id: msg.id,
          encounterId: msg.encounterId,
          senderId: msg.senderId,
          body: msg.body,
          createdAt: new Date(msg.createdAt).getTime(),
          syncStatus: 'synced'
        }));

        await syncDb.messages_cache.bulkPut(toCache);
      }

      // Update cursor and Ack
      if (nextCursor) {
        localStorage.setItem('medlink_sync_cursor', nextCursor.toString());
        await api.post('/sync/ack', { cursor: nextCursor });
      }
    } catch (err) {
      console.error('Pull sync failed:', err);
    }
  }

  async retryItem(id: string) {
    await syncDb.outbox.update(id, { status: 'pending', retryCount: 0, error: undefined });
    await this.sync();
  }

  async retryAllFailed() {
    const failed = await syncDb.outbox.where('status').anyOf('failed_error', 'failed_conflict').toArray();
    if (failed.length > 0) {
      await syncDb.outbox.bulkPut(failed.map(f => ({ ...f, status: 'pending', retryCount: 0, error: undefined })));
    }
    await this.sync();
  }

  async dismissItem(id: string) {
    await syncDb.outbox.delete(id);
  }

  private async pushOutbox() {
    // Recover any entries left in 'syncing' from an interrupted page refresh
    const staleSyncing = await syncDb.outbox.where('status').equals('syncing').toArray();
    if (staleSyncing.length > 0) {
      await syncDb.outbox.bulkPut(staleSyncing.map(s => ({ ...s, status: 'pending' })));
    }

    const candidates = await syncDb.outbox
      .where('status')
      .anyOf('pending', 'failed_error')
      .toArray();
    const pending = candidates.filter(p => (p.retryCount || 0) < 5);

    if (pending.length === 0) return;

    // Mark as syncing locally
    await syncDb.outbox.bulkPut(
      pending.map(p => ({ ...p, status: 'syncing' }))
    );

    try {
      const payload = pending.map(p => ({
        idempotencyKey: p.id,
        entityType: p.entityType,
        action: p.action,
        payload: p.payload,
        timestamp: p.timestamp
      }));

      const res = await api.post('/sync/push', { operations: payload });
      const results = res.data.results || [];

      for (const result of results) {
        if (result.status === 'success') {
          await syncDb.outbox.delete(result.idempotencyKey);
          const cached = await syncDb.messages_cache.get(result.idempotencyKey);
          if (cached) {
            await syncDb.messages_cache.delete(result.idempotencyKey);
            await syncDb.messages_cache.put({
              ...cached,
              id: result.serverId,
              syncStatus: 'synced'
            });
          }
        } else if (result.status === 'conflict') {
          await syncDb.outbox.update(result.idempotencyKey, {
            status: 'failed_conflict',
            error: result.error || 'Conflict with server state'
          });
        } else {
          const item = pending.find(p => p.id === result.idempotencyKey);
          const errMsg = String(result.error || 'Sync rejected by server');
          const isPermanent = /not authorized|unsupported|missing|not found|invalid/i.test(errMsg);
          await syncDb.outbox.update(result.idempotencyKey, {
            status: 'failed_error',
            retryCount: isPermanent ? 5 : (item?.retryCount || 0) + 1,
            error: errMsg
          });
        }
      }
    } catch (err: any) {
      console.error('Push sync failed:', err);
      const httpStatus = err?.response?.status;
      const isPermanent = httpStatus === 400 || httpStatus === 401 || httpStatus === 403 || httpStatus === 404;
      const errMsg = err?.response?.data?.error || err.message || 'Network error';
      await syncDb.outbox.bulkPut(
        pending.map(p => ({
          ...p,
          status: 'failed_error',
          retryCount: isPermanent ? 5 : (p.retryCount || 0) + 1,
          error: errMsg
        }))
      );
    }
  }
}

export const syncManager = new SyncManager();
