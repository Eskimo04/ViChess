import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';

import type { Account } from '@/lib/db/accounts';
import { isSyncRunning, runSync } from '@/state/sync';

/** New games are fetched when the screen shows and the last sync is older than this. */
const AUTO_SYNC_AFTER_MS = 15 * 60_000;

const syncIfStale = (account: Account | undefined) => {
  if (!account || isSyncRunning(account.id)) return;
  const stale = !account.lastSyncedAt || Date.now() - account.lastSyncedAt > AUTO_SYNC_AFTER_MS;
  // Failures (e.g. offline) are kept in the sync store and shown quietly.
  if (stale) runSync(account.id).catch(() => undefined);
};

/** Imports new games of the account when its screen is shown or the app returns. */
export function useAutoSync(account: Account | undefined) {
  useFocusEffect(
    useCallback(() => {
      syncIfStale(account);
    }, [account]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncIfStale(account);
    });
    return () => subscription.remove();
  }, [account]);
}
