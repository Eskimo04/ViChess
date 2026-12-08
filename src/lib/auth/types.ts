export interface LichessAuth {
  token: string;
  /** Lichess user id (lowercase) the token belongs to. */
  userId: string;
  username: string;
  /** ms timestamp; Lichess tokens from PKCE last about a year. */
  expiresAt?: number;
}
