import { Text, type TextProps, type TextStyle } from 'react-native';

import { type as typeStyles, useAppTheme } from '@/theme';

export type TextVariant = keyof typeof typeStyles;
export type TextTone =
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'onAccent';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Overrides `tone`. */
  color?: string;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
}

export function AppText({
  variant = 'body',
  tone = 'primary',
  color,
  weight,
  align,
  style,
  ...rest
}: AppTextProps) {
  const { colors } = useAppTheme();
  const tones: Record<TextTone, string> = {
    primary: colors.text,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: colors.accent,
    success: colors.success,
    warning: colors.warning,
    danger: colors.danger,
    onAccent: colors.accentText,
  };
  return (
    <Text
      {...rest}
      style={[
        typeStyles[variant],
        { color: color ?? tones[tone] },
        weight ? { fontWeight: weight } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
