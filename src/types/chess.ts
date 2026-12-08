export const MoveClassification = {
  Blunder: 'blunder',
  Mistake: 'mistake',
  Inaccuracy: 'inaccuracy',
  Okay: 'okay',
  Excellent: 'excellent',
  Best: 'best',
  Forced: 'forced',
  Opening: 'opening',
  Perfect: 'perfect',
  Splendid: 'splendid',
} as const;
export type MoveClassification = (typeof MoveClassification)[keyof typeof MoveClassification];

export const Color = { White: 'w', Black: 'b' } as const;
export type Color = (typeof Color)[keyof typeof Color];

export interface LineEval {
  /** Principal variation in UCI notation. */
  pv: string[];
  /** Centipawns from White's point of view. */
  cp?: number;
  /** Moves to mate from White's point of view (negative: Black mates). */
  mate?: number;
  depth: number;
  multiPv: number;
}

export interface PositionEval {
  bestMove?: string;
  moveClassification?: MoveClassification;
  opening?: string;
  lines: LineEval[];
}

export interface Accuracy {
  white: number;
  black: number;
}

export interface EstimatedElo {
  white: number;
  black: number;
}

export interface AnalysisSettings {
  engine: string;
  depth: number;
  multiPv: number;
  date: string;
}

export interface GameEval {
  positions: PositionEval[];
  accuracy: Accuracy;
  estimatedElo?: EstimatedElo;
  settings: AnalysisSettings;
}

export interface Player {
  name: string;
  rating?: number;
  avatarUrl?: string;
  title?: string;
}

export interface Clock {
  hours: number;
  minutes: number;
  seconds: number;
  tenths: number;
}
