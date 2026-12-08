export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceRaised: string;
  border: string;
  separator: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  success: string;
  warning: string;
  danger: string;
  overlay: string;
  shadow: string;
}

export interface BaseTheme {
  id: string;
  name: string;
  dark: boolean;
  colors: Omit<ThemeColors, 'accent' | 'accentText' | 'accentSoft'>;
}

export const LIGHT_THEMES: BaseTheme[] = [
  {
    id: 'daylight',
    name: 'Daylight',
    dark: false,
    colors: {
      background: '#F2F2F6',
      surface: '#FFFFFF',
      surfaceAlt: '#EAEAF0',
      surfaceRaised: '#FFFFFF',
      border: 'rgba(60,60,67,0.14)',
      separator: 'rgba(60,60,67,0.12)',
      text: '#111114',
      textSecondary: '#5F616B',
      textTertiary: '#9A9CA6',
      success: '#2F9E5B',
      warning: '#D9921B',
      danger: '#D64545',
      overlay: 'rgba(0,0,0,0.35)',
      shadow: 'rgba(20,20,40,0.12)',
    },
  },
  {
    id: 'sepia',
    name: 'Parchment',
    dark: false,
    colors: {
      background: '#F3EEE4',
      surface: '#FFFCF6',
      surfaceAlt: '#E9E1D2',
      surfaceRaised: '#FFFDF9',
      border: 'rgba(90,60,30,0.16)',
      separator: 'rgba(90,60,30,0.12)',
      text: '#2A2017',
      textSecondary: '#6E5F4F',
      textTertiary: '#A39380',
      success: '#3C8F4F',
      warning: '#C9861A',
      danger: '#C4473B',
      overlay: 'rgba(40,25,10,0.35)',
      shadow: 'rgba(60,40,20,0.14)',
    },
  },
  {
    id: 'frost',
    name: 'Frost',
    dark: false,
    colors: {
      background: '#EEF2F7',
      surface: '#FFFFFF',
      surfaceAlt: '#E1E8F0',
      surfaceRaised: '#FFFFFF',
      border: 'rgba(40,60,90,0.14)',
      separator: 'rgba(40,60,90,0.11)',
      text: '#0F1722',
      textSecondary: '#556273',
      textTertiary: '#91A0B2',
      success: '#2C9A6A',
      warning: '#D18F1F',
      danger: '#D2474F',
      overlay: 'rgba(10,20,35,0.35)',
      shadow: 'rgba(20,40,70,0.12)',
    },
  },
];

export const DARK_THEMES: BaseTheme[] = [
  {
    id: 'graphite',
    name: 'Graphite',
    dark: true,
    colors: {
      background: '#111215',
      surface: '#1B1C21',
      surfaceAlt: '#25272D',
      surfaceRaised: '#22242A',
      border: 'rgba(255,255,255,0.08)',
      separator: 'rgba(255,255,255,0.07)',
      text: '#F3F3F6',
      textSecondary: '#A4A6AF',
      textTertiary: '#6E7079',
      success: '#4CC47B',
      warning: '#F0B03C',
      danger: '#F06262',
      overlay: 'rgba(0,0,0,0.55)',
      shadow: 'rgba(0,0,0,0.5)',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight (OLED)',
    dark: true,
    colors: {
      background: '#000000',
      surface: '#0F0F12',
      surfaceAlt: '#1A1A1F',
      surfaceRaised: '#151519',
      border: 'rgba(255,255,255,0.09)',
      separator: 'rgba(255,255,255,0.08)',
      text: '#F5F5F7',
      textSecondary: '#A1A1AA',
      textTertiary: '#66666F',
      success: '#4CC47B',
      warning: '#F0B03C',
      danger: '#F06262',
      overlay: 'rgba(0,0,0,0.65)',
      shadow: 'rgba(0,0,0,0.6)',
    },
  },
  {
    id: 'slate',
    name: 'Slate',
    dark: true,
    colors: {
      background: '#0E151D',
      surface: '#16202A',
      surfaceAlt: '#1F2B37',
      surfaceRaised: '#1A2531',
      border: 'rgba(180,210,255,0.09)',
      separator: 'rgba(180,210,255,0.07)',
      text: '#EEF3F8',
      textSecondary: '#9DAABA',
      textTertiary: '#647283',
      success: '#4CC488',
      warning: '#F0B03C',
      danger: '#F06A6A',
      overlay: 'rgba(0,5,10,0.6)',
      shadow: 'rgba(0,0,0,0.5)',
    },
  },
  {
    id: 'forest',
    name: 'Forest',
    dark: true,
    colors: {
      background: '#0D1410',
      surface: '#151F19',
      surfaceAlt: '#1E2A22',
      surfaceRaised: '#19241D',
      border: 'rgba(190,255,210,0.08)',
      separator: 'rgba(190,255,210,0.07)',
      text: '#EEF5EF',
      textSecondary: '#9FB2A4',
      textTertiary: '#65786A',
      success: '#5BCB85',
      warning: '#E9B44C',
      danger: '#EE6B63',
      overlay: 'rgba(0,8,3,0.6)',
      shadow: 'rgba(0,0,0,0.5)',
    },
  },
];

export interface AccentColor {
  id: string;
  name: string;
  color: string;
}

export const ACCENTS: AccentColor[] = [
  { id: 'ocean', name: 'Ocean', color: '#3B9AC6' },
  { id: 'emerald', name: 'Emerald', color: '#2FA866' },
  { id: 'violet', name: 'Violet', color: '#7C5CFF' },
  { id: 'indigo', name: 'Indigo', color: '#4F6BED' },
  { id: 'teal', name: 'Teal', color: '#13A89E' },
  { id: 'lime', name: 'Lime', color: '#7BAE2E' },
  { id: 'amber', name: 'Amber', color: '#E59A2B' },
  { id: 'coral', name: 'Coral', color: '#F26D50' },
  { id: 'crimson', name: 'Crimson', color: '#E04452' },
  { id: 'rose', name: 'Rose', color: '#E2508F' },
  { id: 'plum', name: 'Plum', color: '#A64FC4' },
  { id: 'graphite', name: 'Graphite', color: '#6E7583' },
];

// ---- color helpers -------------------------------------------------------------

export const hexToRgb = (hex: string): [number, number, number] => {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((c) => c + c)
          .join('')
      : value.slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

const toHex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');

export const rgbToHex = (r: number, g: number, b: number) => `#${toHex(r)}${toHex(g)}${toHex(b)}`;

export const withAlpha = (hex: string, alpha: number): string => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

/** Relative luminance (0-1). */
export const luminance = (hex: string): number => {
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

export const readableTextOn = (hex: string): string => (luminance(hex) > 0.45 ? '#111114' : '#FFFFFF');

export const mix = (a: string, b: string, amount: number): string => {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * amount, g1 + (g2 - g1) * amount, b1 + (b2 - b1) * amount);
};

const rgbToHsl = (r: number, g: number, b: number): [number, number, number] => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
};

const hslToRgb = (h: number, s: number, l: number): [number, number, number] => {
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hk = (((h % 360) + 360) % 360) / 360;
  return [hue2rgb(p, q, hk + 1 / 3) * 255, hue2rgb(p, q, hk) * 255, hue2rgb(p, q, hk - 1 / 3) * 255];
};

/** Rotates the hue of a color by `degrees` (Chesskit's "board hue"). */
export const rotateHue = (hex: string, degrees: number): string => {
  if (!degrees) return hex;
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return rgbToHex(...hslToRgb(h + degrees, s, l));
};
