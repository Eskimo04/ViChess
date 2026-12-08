import { createContext, useContext, useMemo } from 'react';
import { Platform, useColorScheme, type TextStyle } from 'react-native';

import { useSettings } from '@/state/settings';
import { MoveClassification } from '@/types/chess';
import { getBoardColors, type BoardColors } from './boards';
import {
  ACCENTS,
  DARK_THEMES,
  LIGHT_THEMES,
  mix,
  readableTextOn,
  withAlpha,
  type ThemeColors,
} from './palettes';

export interface AppTheme {
  dark: boolean;
  colors: ThemeColors;
  board: BoardColors;
  pieceSet: string;
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 36 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

const font = Platform.select({ ios: 'System', android: undefined, default: undefined });

export const type = {
  largeTitle: { fontSize: 32, fontWeight: '800', letterSpacing: 0.2, fontFamily: font },
  title: { fontSize: 22, fontWeight: '700', fontFamily: font },
  title2: { fontSize: 19, fontWeight: '700', fontFamily: font },
  headline: { fontSize: 17, fontWeight: '600', fontFamily: font },
  body: { fontSize: 16, fontWeight: '400', fontFamily: font },
  callout: { fontSize: 15, fontWeight: '400', fontFamily: font },
  subhead: { fontSize: 14, fontWeight: '500', fontFamily: font },
  footnote: { fontSize: 13, fontWeight: '400', fontFamily: font },
  caption: { fontSize: 12, fontWeight: '500', fontFamily: font },
  mono: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
} satisfies Record<string, TextStyle>;

export const CLASSIFICATION_COLORS: Record<MoveClassification, string> = {
  [MoveClassification.Opening]: '#dbac86',
  [MoveClassification.Forced]: '#dbac86',
  [MoveClassification.Splendid]: '#19d4af',
  [MoveClassification.Perfect]: '#3894eb',
  [MoveClassification.Best]: '#22ac38',
  [MoveClassification.Excellent]: '#22ac38',
  [MoveClassification.Okay]: '#74b038',
  [MoveClassification.Inaccuracy]: '#f2be1f',
  [MoveClassification.Mistake]: '#e69f00',
  [MoveClassification.Blunder]: '#df5353',
};

export const CLASSIFICATION_LABELS: Record<MoveClassification, string> = {
  [MoveClassification.Opening]: 'Book',
  [MoveClassification.Forced]: 'Forced',
  [MoveClassification.Splendid]: 'Splendid',
  [MoveClassification.Perfect]: 'Perfect',
  [MoveClassification.Best]: 'Best',
  [MoveClassification.Excellent]: 'Excellent',
  [MoveClassification.Okay]: 'Okay',
  [MoveClassification.Inaccuracy]: 'Inaccuracy',
  [MoveClassification.Mistake]: 'Mistake',
  [MoveClassification.Blunder]: 'Blunder',
};

/** Sentence used after "<move> is ..." (from Chesskit). */
export const CLASSIFICATION_SENTENCES: Record<MoveClassification, string> = {
  [MoveClassification.Opening]: 'an opening move',
  [MoveClassification.Forced]: 'forced',
  [MoveClassification.Splendid]: 'splendid !!',
  [MoveClassification.Perfect]: 'the only good move !',
  [MoveClassification.Best]: 'the best move',
  [MoveClassification.Excellent]: 'excellent',
  [MoveClassification.Okay]: 'an okay move',
  [MoveClassification.Inaccuracy]: 'an inaccuracy',
  [MoveClassification.Mistake]: 'a mistake',
  [MoveClassification.Blunder]: 'a blunder',
};

export const buildTheme = (
  dark: boolean,
  baseId: string,
  accentId: string,
  boardTheme: string,
  boardHue: number,
  pieceSet: string,
): AppTheme => {
  const bases = dark ? DARK_THEMES : LIGHT_THEMES;
  const base = bases.find((theme) => theme.id === baseId) ?? bases[0];
  const accent = (ACCENTS.find((a) => a.id === accentId) ?? ACCENTS[0]).color;
  return {
    dark,
    colors: {
      ...base.colors,
      accent,
      accentText: readableTextOn(accent),
      accentSoft: dark ? withAlpha(accent, 0.18) : mix(accent, '#FFFFFF', 0.86),
    },
    board: getBoardColors(boardTheme, boardHue),
    pieceSet,
  };
};

/** Builds the theme from the user's settings; used once by the theme provider. */
export function useComputedTheme(): AppTheme {
  const system = useColorScheme();
  const appearance = useSettings((s) => s.appearance);
  const lightTheme = useSettings((s) => s.lightTheme);
  const darkTheme = useSettings((s) => s.darkTheme);
  const accent = useSettings((s) => s.accent);
  const boardTheme = useSettings((s) => s.boardTheme);
  const boardHue = useSettings((s) => s.boardHue);
  const pieceSet = useSettings((s) => s.pieceSet);

  const dark = appearance === 'system' ? system === 'dark' : appearance === 'dark';

  return useMemo(
    () => buildTheme(dark, dark ? darkTheme : lightTheme, accent, boardTheme, boardHue, pieceSet),
    [dark, darkTheme, lightTheme, accent, boardTheme, boardHue, pieceSet],
  );
}

export const AppThemeContext = createContext<AppTheme>(
  buildTheme(false, 'daylight', 'ocean', 'walnut', 0, 'cburnett'),
);

export function useAppTheme(): AppTheme {
  return useContext(AppThemeContext);
}
