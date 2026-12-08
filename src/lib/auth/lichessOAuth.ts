import * as AuthSession from 'expo-auth-session';

import { getJson, request } from '@/lib/api/http';
import { clearLichessAuth, getLichessAuth, setLichessAuth, type LichessAuth } from './lichessAuth';

/**
 * Lichess accepts PKCE sign-ins from any public client: no app registration or
 * secret is needed. No scopes are requested; the token only identifies the
 * user, which lets ViChess download their games at the faster rate.
 */
const CLIENT_ID = 'vichess';

const discovery: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://lichess.org/oauth',
  tokenEndpoint: 'https://lichess.org/api/token',
};

export const LICHESS_REDIRECT_PATH = 'oauth/lichess';

export class SignInCancelledError extends Error {
  constructor() {
    super('Sign-in cancelled.');
    this.name = 'SignInCancelledError';
  }
}

/** Opens the Lichess sign-in page; resolves with the stored token info. */
export async function signInWithLichess(): Promise<LichessAuth> {
  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'vichess', path: LICHESS_REDIRECT_PATH });
  const authRequest = new AuthSession.AuthRequest({
    clientId: CLIENT_ID,
    redirectUri,
    scopes: [],
    usePKCE: true,
    responseType: AuthSession.ResponseType.Code,
  });
  const result = await authRequest.promptAsync(discovery);
  if (result.type === 'error') {
    throw new Error(result.error?.description ?? result.params.error_description ?? 'Lichess refused the sign-in.');
  }
  if (result.type !== 'success') throw new SignInCancelledError();

  const tokens = await AuthSession.exchangeCodeAsync(
    {
      clientId: CLIENT_ID,
      code: result.params.code,
      redirectUri,
      extraParams: authRequest.codeVerifier ? { code_verifier: authRequest.codeVerifier } : undefined,
    },
    discovery,
  );

  const account = await getJson<{ id: string; username: string }>('https://lichess.org/api/account', {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  const auth: LichessAuth = {
    token: tokens.accessToken,
    userId: account.id,
    username: account.username,
    expiresAt: tokens.expiresIn ? Date.now() + tokens.expiresIn * 1000 : undefined,
  };
  await setLichessAuth(auth);
  return auth;
}

/** Forgets the token and revokes it on Lichess (best effort). */
export async function signOutOfLichess(): Promise<void> {
  const auth = await getLichessAuth();
  await clearLichessAuth();
  if (!auth) return;
  await request('https://lichess.org/api/token', {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${auth.token}` },
    timeoutMs: 8000,
  }).catch(() => undefined);
}
