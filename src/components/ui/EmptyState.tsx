import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { spacing, useAppTheme } from '@/theme';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { AppText } from './Text';

interface Props {
  icon: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, message, actionLabel, onAction, style }: Props) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.container, style]}>
      <View style={[styles.circle, { backgroundColor: colors.accentSoft }]}>
        <Icon ios={icon.ios} md={icon.md} size={30} color={colors.accent} />
      </View>
      <AppText variant="title2" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="callout" tone="secondary" align="center" style={styles.message}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button title={actionLabel} onPress={onAction} style={styles.action} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    gap: spacing.sm,
  },
  circle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  message: {
    maxWidth: 340,
  },
  action: {
    marginTop: spacing.md,
  },
});
