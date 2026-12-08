import * as SecureStore from 'expo-secure-store';

import type { LichessAuth } from './types';

export type { LichessAuth } from './types';

const KEY = 'vichess.lichess.auth';

/** The Lichess token lives in the Keychain / Android Keystore, never in plain storage. */
export async function getLichessAuth(): Promise<LichessAuth | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const auth = JSON.parse(raw) as LichessAuth;
    if (auth.expiresAt && auth.expiresAt < Date.now()) {
      await clearLichessAuth();
      return null;
    }
    return auth;
  } catch {
    return null;
  }
}

export async function setLichessAuth(auth: LichessAuth) {
  await SecureStore.setItemAsync(KEY, JSON.stringify(auth), {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
  });
}

export async function clearLichessAuth() {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // nothing stored
  }
}
