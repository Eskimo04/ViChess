import { rotateHue } from './palettes';

export interface BoardTheme {
  id: string;
  name: string;
  light: string;
  dark: string;
}

/** Flat two-tone boards. */
export const BOARD_THEMES: BoardTheme[] = [
  { id: 'walnut', name: 'Walnut', light: '#EED7B4', dark: '#B0815A' },
  { id: 'meadow', name: 'Meadow', light: '#E7EBD3', dark: '#6E9659' },
  { id: 'harbor', name: 'Harbor', light: '#DCE6EE', dark: '#7A98B2' },
  { id: 'stone', name: 'Stone', light: '#DEDEDB', dark: '#8E8E89' },
  { id: 'lavender', name: 'Lavender', light: '#E9E2F5', dark: '#8D77B7' },
  { id: 'terracotta', name: 'Terracotta', light: '#F4DFD3', dark: '#C9826A' },
  { id: 'glacier', name: 'Glacier', light: '#EDF3F8', dark: '#A3BCD0' },
  { id: 'mahogany', name: 'Mahogany', light: '#E3C3A1', dark: '#7F4E35' },
  { id: 'dusk', name: 'Dusk', light: '#6F7F90', dark: '#3A4653' },
  { id: 'blossom', name: 'Blossom', light: '#F6E3E8', dark: '#C77A8E' },
  { id: 'dune', name: 'Dune', light: '#F1E4C8', dark: '#C49C62' },
  { id: 'sage', name: 'Sage', light: '#E4E9DF', dark: '#8FA588' },
];

export interface BoardColors {
  light: string;
  dark: string;
  /** Text color for coordinates drawn on light / dark squares. */
  onLight: string;
  onDark: string;
  lastMove: string;
  selected: string;
  check: string;
  moveDot: string;
  premark: string;
}

export const getBoardTheme = (id: string): BoardTheme =>
  BOARD_THEMES.find((theme) => theme.id === id) ?? BOARD_THEMES[0];

export const getBoardColors = (id: string, hue = 0): BoardColors => {
  const theme = getBoardTheme(id);
  const light = rotateHue(theme.light, hue);
  const dark = rotateHue(theme.dark, hue);
  return {
    light,
    dark,
    onLight: dark,
    onDark: light,
    lastMove: 'rgba(250, 213, 65, 0.5)',
    selected: 'rgba(250, 213, 65, 0.6)',
    check: 'rgba(235, 70, 60, 0.75)',
    moveDot: 'rgba(0, 0, 0, 0.16)',
    premark: 'rgba(235, 97, 80, 0.8)',
  };
};
