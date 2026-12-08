import type { ComponentRef, ReactNode, Ref } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, useAppTheme } from '@/theme';

interface Props extends Omit<ScrollViewProps, 'children' | 'refreshControl'> {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Width cap for tablets and the web. */
  maxWidth?: number;
  ref?: Ref<ComponentRef<typeof ScrollView>>;
}

/** Scrolling screen body that sits under the native header and tab bar. */
export function ScrollScreen({
  children,
  contentStyle,
  refreshing,
  onRefresh,
  maxWidth = 720,
  ref,
  ...rest
}: Props) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={ref}
      {...rest}
      style={[styles.scroll, { backgroundColor: colors.background }, rest.style]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} />
        ) : undefined
      }
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xxxl + insets.bottom }]}
    >
      <View style={[styles.inner, { maxWidth }, contentStyle]}>{children}</View>
    </ScrollView>
  );
}

/** Non-scrolling screen body. */
export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useAppTheme();
  return <View style={[styles.scroll, { backgroundColor: colors.background }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    gap: spacing.xl,
  },
});
