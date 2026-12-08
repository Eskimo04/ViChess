import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptic } from '@/lib/feedback';
import { useAppTheme } from '@/theme';

export interface TapProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  /** Light haptic on press. */
  haptics?: boolean;
  /** Android ripple; on by default. */
  ripple?: boolean;
  /** Ripple confined to the view (default) or round and unbounded. */
  borderless?: boolean;
  children?: ReactNode;
}

/** Pressable with platform feedback: ripple on Android, fade elsewhere. */
export function Tap({
  style,
  pressedStyle,
  haptics = false,
  ripple = true,
  borderless = false,
  onPress,
  disabled,
  children,
  ...rest
}: TapProps) {
  const { dark } = useAppTheme();
  const handlePress = (event: GestureResponderEvent) => {
    if (haptics) haptic('selection');
    onPress?.(event);
  };
  const android = Platform.OS === 'android';
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPress={onPress ? handlePress : undefined}
      android_ripple={
        android && ripple && !disabled
          ? { color: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)', borderless, foreground: true }
          : undefined
      }
      style={({ pressed }) => [
        style,
        pressed && !android ? { opacity: 0.55 } : null,
        pressed ? pressedStyle : null,
        disabled ? { opacity: 0.4 } : null,
        Platform.OS === 'web' ? ({ cursor: disabled ? 'default' : 'pointer' } as ViewStyle) : null,
      ]}
      accessibilityState={{ disabled: !!disabled, ...rest.accessibilityState }}
      hitSlop={rest.hitSlop ?? 4}
    >
      {children}
    </Pressable>
  );
}
