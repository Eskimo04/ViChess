import { create } from 'zustand';

import { isAbortError } from '@/lib/api/http';
import { invalidateGameData } from '@/lib/queryClient';
import { loadOlderGames, syncAccount, SyncCancelledError } from '@/lib/sync/sync';

export type SyncMode = 'new' | 'older';

export interface SyncEntry {
  running: boolean;
  mode: SyncMode;
  /** What is being imported right now. */
  label?: string;
  /** Games added by the current or last run. */
  added: number;
  error?: string;
  finishedAt?: number;
}

interface SyncStore {
  entries: Record<string, SyncEntry | undefined>;
}

export const useSyncStore = create<SyncStore>(() => ({ entries: {} }));

const controllers = new Map<string, AbortController>();

const update = (accountId: string, patch: Partial<SyncEntry>) =>
  useSyncStore.setState((state) => {
    const previous: SyncEntry = state.entries[accountId] ?? { running: false, mode: 'new', added: 0 };
    return { entries: { ...state.entries, [accountId]: { ...previous, ...patch } } };
  });

export const useSyncEntry = (accountId: string | undefined) =>
  useSyncStore((state) => (accountId ? state.entries[accountId] : undefined));

/**
 * Imports new games (or older ones) for an account. Resolves with the number
 * of games added, or null when cancelled. Errors are stored and rethrown.
 */
export async function runSync(accountId: string, mode: SyncMode = 'new'): Promise<number | null> {
  if (controllers.has(accountId)) return null;
  const controller = new AbortController();
  controllers.set(accountId, controller);
  update(accountId, { running: true, mode, added: 0, label: undefined, error: undefined });
  let lastAdded = 0;
  try {
    const run = mode === 'new' ? syncAccount : loadOlderGames;
    const outcome = await run(accountId, {
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.added > lastAdded) {
          lastAdded = progress.added;
          invalidateGameData();
        }
        update(accountId, { label: progress.label, added: progress.added });
      },
    });
    update(accountId, { running: false, added: outcome.added, label: undefined, finishedAt: Date.now() });
    return outcome.added;
  } catch (error) {
    if (error instanceof SyncCancelledError || isAbortError(error)) {
      update(accountId, { running: false, label: undefined });
      return null;
    }
    const message = error instanceof Error ? error.message : 'Sync failed.';
    update(accountId, { running: false, label: undefined, error: message });
    throw error;
  } finally {
    controllers.delete(accountId);
    invalidateGameData();
  }
}

export function cancelSync(accountId: string) {
  controllers.get(accountId)?.abort();
}

export const isSyncRunning = (accountId: string) => controllers.has(accountId);
