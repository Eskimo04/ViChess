import { ActionSheetIOS, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { haptic } from '@/lib/feedback';
import { radius, spacing, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

export interface SheetOption {
  key: string;
  label: string;
  icon?: IconName;
  destructive?: boolean;
  disabled?: boolean;
}

export interface SheetRequest {
  title?: string;
  message?: string;
  options: SheetOption[];
  onSelect: (key: string) => void;
}

const useSheetStore = create<{ sheet: SheetRequest | null }>(() => ({ sheet: null }));

const close = () => useSheetStore.setState({ sheet: null });

/**
 * Shows a list of actions: the system action sheet on iOS, a bottom sheet on
 * Android and the web. Used for long-press actions on list rows.
 */
export function showActionSheet(request: SheetRequest) {
  const options = request.options.filter((option) => !option.disabled);
  if (!options.length) return;
  haptic('medium');
  if (Platform.OS === 'ios') {
    const labels = [...options.map((option) => option.label), 'Cancel'];
    const destructive = options.flatMap((option, index) => (option.destructive ? [index] : []));
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: request.title,
        message: request.message,
        options: labels,
        cancelButtonIndex: labels.length - 1,
        destructiveButtonIndex: destructive.length ? destructive : undefined,
      },
      (index) => {
        if (index < options.length) request.onSelect(options[index].key);
      },
    );
    return;
  }
  useSheetStore.setState({ sheet: { ...request, options } });
}

/** Rendered once at the root (Android and web). */
export function ActionSheetHost() {
  const sheet = useSheetStore((s) => s.sheet);
  const { colors, dark } = useAppTheme();
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'ios' || !sheet) return null;

  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <Animated.View entering={FadeIn.duration(160)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
      </Animated.View>
      <View style={styles.anchor} pointerEvents="box-none">
        <Animated.View
          entering={SlideInDown.duration(220)}
          style={[
            styles.panel,
            {
              backgroundColor: dark ? colors.surfaceRaised : colors.surface,
              paddingBottom: insets.bottom + spacing.sm,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          {sheet.title || sheet.message ? (
            <View style={styles.header}>
              {sheet.title ? (
                <AppText variant="headline" numberOfLines={2}>
                  {sheet.title}
                </AppText>
              ) : null}
              {sheet.message ? (
                <AppText variant="footnote" tone="secondary">
                  {sheet.message}
                </AppText>
              ) : null}
            </View>
          ) : null}
          {sheet.options.map((option) => (
            <Tap
              key={option.key}
              style={styles.option}
              accessibilityRole="button"
              onPress={() => {
                close();
                sheet.onSelect(option.key);
              }}
            >
              {option.icon ? (
                <Icon
                  ios={option.icon.ios}
                  md={option.icon.md}
                  size={22}
                  color={option.destructive ? colors.danger : colors.textSecondary}
                />
              ) : null}
              <AppText variant="body" tone={option.destructive ? 'danger' : 'primary'}>
                {option.label}
              </AppText>
            </Tap>
          ))}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  anchor: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  panel: {
    width: '100%',
    maxWidth: 560,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: spacing.sm,
  },
  header: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: 2,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 52,
    paddingHorizontal: spacing.xl,
  },
});
