import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing, useAppTheme } from '@/theme';
import { Tap } from './Tap';

interface Props {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Removes the inner padding. */
  flush?: boolean;
  accessibilityLabel?: string;
}

export function Card({ children, onPress, style, flush, accessibilityLabel }: Props) {
  const { colors } = useAppTheme();
  const cardStyle = [
    styles.card,
    { backgroundColor: colors.surface },
    flush ? null : styles.padded,
    style,
  ];
  if (onPress) {
    return (
      <Tap onPress={onPress} style={cardStyle} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
        {children}
      </Tap>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  padded: {
    padding: spacing.lg,
  },
});
