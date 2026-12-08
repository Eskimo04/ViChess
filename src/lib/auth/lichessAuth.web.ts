import type { LichessAuth } from './types';

export type { LichessAuth } from './types';

// The web build is a development preview only: keep the token in memory so it
// is never written to browser storage.
let current: LichessAuth | null = null;

export async function getLichessAuth(): Promise<LichessAuth | null> {
  if (current?.expiresAt && current.expiresAt < Date.now()) current = null;
  return current;
}

export async function setLichessAuth(auth: LichessAuth) {
  current = auth;
}

export async function clearLichessAuth() {
  current = null;
}
