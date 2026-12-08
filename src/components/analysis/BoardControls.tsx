import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { spacing, useAppTheme } from '@/theme';

export const CONTROLS_HEIGHT = 56;

export interface ControlButton {
  key: string;
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  /** Shows the label under the icon. */
  showLabel?: boolean;
  /** Accent color, for the main action. */
  primary?: boolean;
}

interface Props {
  buttons: ControlButton[];
  /** Content above the buttons (e.g. a status line). */
  children?: ReactNode;
}

/** Bar of large buttons pinned to the bottom of a board screen. */
export function BoardControls({ buttons, children }: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.separator, paddingBottom: insets.bottom },
      ]}
    >
      {children}
      <View style={styles.row}>
        {buttons.map((button) => {
          const tint = button.primary ? colors.accent : colors.text;
          return (
            <Tap
              key={button.key}
              onPress={button.onPress}
              disabled={button.disabled}
              haptics
              accessibilityRole="button"
              accessibilityLabel={button.label}
              style={styles.button}
            >
              <Icon ios={button.icon.ios} md={button.icon.md} size={button.showLabel ? 22 : 26} color={tint} weight="semibold" />
              {button.showLabel ? (
                <AppText variant="caption" color={button.primary ? colors.accent : colors.textSecondary} numberOfLines={1}>
                  {button.label}
                </AppText>
              ) : null}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

export const NAV_ICONS = {
  first: { ios: 'backward.end.fill', md: 'first_page' },
  prev: { ios: 'chevron.left', md: 'chevron_left' },
  next: { ios: 'chevron.right', md: 'chevron_right' },
  last: { ios: 'forward.end.fill', md: 'last_page' },
  flip: { ios: 'arrow.up.arrow.down', md: 'swap_vert' },
} satisfies Record<string, IconName>;

/** Arrow keys (and Home/End) move through the game on the web. */
export function useKeyboardNavigation(handlers: {
  prev: () => void;
  next: () => void;
  first: () => void;
  last: () => void;
}) {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const action =
        event.key === 'ArrowLeft'
          ? 'prev'
          : event.key === 'ArrowRight'
            ? 'next'
            : event.key === 'ArrowUp' || event.key === 'Home'
              ? 'first'
              : event.key === 'ArrowDown' || event.key === 'End'
                ? 'last'
                : null;
      if (!action) return;
      event.preventDefault();
      latest.current[action]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    height: CONTROLS_HEIGHT,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: spacing.sm,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
