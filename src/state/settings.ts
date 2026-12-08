import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_PIECE_SET } from '@/theme/pieces';
import { kvStorage } from './storage';

export type AppearanceMode = 'system' | 'light' | 'dark';
export type ColorChoice = 'w' | 'b' | 'random';
export type ExplorerSource = 'masters' | 'lichess' | 'personal';

export interface Settings {
  // Appearance
  appearance: AppearanceMode;
  lightTheme: string;
  darkTheme: string;
  accent: string;
  boardTheme: string;
  boardHue: number;
  pieceSet: string;
  showCoordinates: boolean;
  animateMoves: boolean;
  showLegalMoves: boolean;
  // Feedback
  sounds: boolean;
  haptics: boolean;
  // Engine & analysis
  depth: number;
  multiPv: number;
  /** undefined = automatic */
  threads?: number;
  /** MB; undefined = automatic */
  hash?: number;
  showBestMoveArrow: boolean;
  showPlayerMoveIcon: boolean;
  showEvalBar: boolean;
  showEngineLines: boolean;
  useCloudEval: boolean;
  reviewDepth: number;
  // Play
  botElo: number;
  playColor: ColorChoice;
  // Accounts
  activeAccountId?: string;
  // Opening trainer
  newCardsPerDay: number;
  explorerSource: ExplorerSource;
  explorerSpeeds: string[];
  explorerRatings: number[];
  /** Win-% drop for flagging repertoire moves in engine checks. */
  engineCheckThreshold: number;
}

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  lightTheme: 'daylight',
  darkTheme: 'graphite',
  accent: 'ocean',
  boardTheme: 'walnut',
  boardHue: 0,
  pieceSet: DEFAULT_PIECE_SET,
  showCoordinates: true,
  animateMoves: true,
  showLegalMoves: true,
  sounds: true,
  haptics: true,
  depth: 18,
  multiPv: 3,
  threads: undefined,
  hash: undefined,
  showBestMoveArrow: true,
  showPlayerMoveIcon: true,
  showEvalBar: true,
  showEngineLines: true,
  useCloudEval: true,
  reviewDepth: 16,
  botElo: 1320,
  playColor: 'w',
  activeAccountId: undefined,
  newCardsPerDay: 10,
  explorerSource: 'masters',
  explorerSpeeds: ['blitz', 'rapid', 'classical'],
  explorerRatings: [1600, 1800, 2000, 2200, 2500],
  engineCheckThreshold: 8,
};

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (patch) => set(patch),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: 'vichess-settings',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      partialize: ({ set: _set, reset: _reset, ...settings }) => settings,
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<Settings>) }),
    },
  ),
);

/** Read settings outside React. */
export const getSettings = (): Settings => useSettings.getState();
