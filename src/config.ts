import Constants from 'expo-constants';

/** App-wide links and constants. */
export const APP_NAME = 'ViChess';

/** Where the source code lives (set in app.json → extra.sourceUrl). */
export const SOURCE_URL: string | undefined =
  (Constants.expoConfig?.extra as { sourceUrl?: string } | undefined)?.sourceUrl || undefined;

export const CHESSKIT_URL = 'https://github.com/GuillaumeSD/Chesskit';
export const STOCKFISH_URL = 'https://stockfishchess.org';
export const LICENSE_NAME = 'GNU AGPL v3.0 or later';

export const profileUrl = (platform: 'chesscom' | 'lichess', username: string) =>
  platform === 'chesscom'
    ? `https://www.chess.com/member/${encodeURIComponent(username)}`
    : `https://lichess.org/@/${encodeURIComponent(username)}`;
