import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { haptic } from '@/lib/feedback';
import { radius, spacing, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

interface Toast {
  id: number;
  message: string;
  tone: ToastTone;
  icon?: IconName;
  action?: ToastAction;
}

interface ToastStore {
  toast: Toast | null;
  show: (toast: Omit<Toast, 'id'>) => void;
  hide: () => void;
}

let counter = 0;

const useToastStore = create<ToastStore>((set) => ({
  toast: null,
  show: (toast) => set({ toast: { ...toast, id: ++counter } }),
  hide: () => set({ toast: null }),
}));

const ICONS: Record<ToastTone, IconName> = {
  info: { ios: 'info.circle.fill', md: 'info' },
  success: { ios: 'checkmark.circle.fill', md: 'check_circle' },
  error: { ios: 'exclamationmark.triangle.fill', md: 'warning' },
};

/** Shows a short message at the top of the screen, optionally with a button (e.g. Undo). */
export function showToast(message: string, tone: ToastTone = 'info', icon?: IconName, action?: ToastAction) {
  if (tone === 'error') haptic('error');
  else if (tone === 'success') haptic('success');
  useToastStore.getState().show({ message, tone, icon, action });
}

/** Rendered once at the root. */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const hide = useToastStore((s) => s.hide);
  const { colors, dark } = useAppTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, toast.tone === 'error' || toast.action ? 4500 : 2600);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  if (!toast) return null;
  const icon = toast.icon ?? ICONS[toast.tone];
  const tint = toast.tone === 'error' ? colors.danger : toast.tone === 'success' ? colors.success : colors.accent;

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.sm }]}>
      <Animated.View key={toast.id} entering={FadeInUp.duration(220)} exiting={FadeOutUp.duration(180)}>
        <Tap
          onPress={hide}
          ripple={false}
          accessibilityRole="alert"
          style={[
            styles.toast,
            {
              backgroundColor: dark ? colors.surfaceRaised : colors.surface,
              borderColor: colors.border,
              boxShadow: dark ? '0 6px 20px rgba(0,0,0,0.5)' : '0 6px 20px rgba(20,20,40,0.16)',
            },
          ]}
        >
          <Icon ios={icon.ios} md={icon.md} size={20} color={tint} />
          <AppText variant="subhead" style={styles.text} numberOfLines={3}>
            {toast.message}
          </AppText>
          {toast.action ? (
            <Tap
              onPress={() => {
                const { action } = toast;
                hide();
                action?.onPress();
              }}
              haptics
              accessibilityRole="button"
              hitSlop={10}
              style={styles.action}
            >
              <AppText variant="subhead" weight="700" color={colors.accent}>
                {toast.action.label}
              </AppText>
            </Tap>
          ) : null}
        </Tap>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    alignItems: 'center',
    zIndex: 1000,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 520,
  },
  text: {
    flexShrink: 1,
  },
  action: {
    marginLeft: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
});
