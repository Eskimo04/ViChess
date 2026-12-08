import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

export type ButtonVariant = 'filled' | 'tinted' | 'gray' | 'plain';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  icon?: IconName;
  variant?: ButtonVariant;
  size?: ButtonSize;
  destructive?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Stretch to the parent's width. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

const HEIGHTS: Record<ButtonSize, number> = { sm: 34, md: 44, lg: 52 };

export function Button({
  title,
  onPress,
  icon,
  variant = 'filled',
  size = 'md',
  destructive,
  disabled,
  loading,
  block,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const base = destructive ? colors.danger : colors.accent;
  const background =
    variant === 'filled'
      ? base
      : variant === 'tinted'
        ? destructive
          ? `${colors.danger}22`
          : colors.accentSoft
        : variant === 'gray'
          ? colors.surfaceAlt
          : 'transparent';
  const foreground =
    variant === 'filled' ? (destructive ? '#FFFFFF' : colors.accentText) : variant === 'gray' ? colors.text : base;
  const textVariant = size === 'sm' ? 'subhead' : 'headline';

  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      haptics
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={[
        styles.button,
        {
          height: HEIGHTS[size],
          paddingHorizontal: size === 'sm' ? spacing.md : spacing.lg,
          backgroundColor: background,
          borderRadius: size === 'sm' ? radius.sm + 2 : radius.md,
        },
        block ? styles.block : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <View style={styles.content}>
          {icon ? (
            <Icon ios={icon.ios} md={icon.md} size={size === 'sm' ? 15 : 18} color={foreground} weight="semibold" />
          ) : null}
          <AppText variant={textVariant} color={foreground} numberOfLines={1}>
            {title}
          </AppText>
        </View>
      )}
    </Tap>
  );
}

export interface IconButtonProps {
  icon: IconName;
  onPress?: () => void;
  accessibilityLabel: string;
  size?: number;
  /** Draws a round filled background. */
  filled?: boolean;
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  size = 40,
  filled = false,
  color,
  disabled,
  style,
}: IconButtonProps) {
  const { colors } = useAppTheme();
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      borderless
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.iconButton,
        { width: size, height: size, borderRadius: size / 2 },
        filled ? { backgroundColor: colors.surfaceAlt } : null,
        style,
      ]}
    >
      <Icon ios={icon.ios} md={icon.md} size={Math.round(size * 0.5)} color={color ?? colors.text} weight="medium" />
    </Tap>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  block: {
    alignSelf: 'stretch',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
