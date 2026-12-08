import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { spacing, useAppTheme } from '@/theme';
import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

interface Props {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  /** Custom color for the selected state. */
  color?: string;
  style?: StyleProp<ViewStyle>;
}

export function Chip({ label, selected = false, onPress, icon, color, style }: Props) {
  const { colors } = useAppTheme();
  const tint = color ?? colors.accent;
  const foreground = selected ? tint : colors.textSecondary;
  return (
    <Tap
      onPress={onPress}
      ripple={!!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected }}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? `${tint}24` : colors.surfaceAlt,
          borderColor: selected ? `${tint}66` : 'transparent',
        },
        style,
      ]}
    >
      {icon ? <Icon ios={icon.ios} md={icon.md} size={13} color={foreground} weight="semibold" /> : null}
      <AppText variant="subhead" color={foreground} weight={selected ? '700' : '500'} numberOfLines={1}>
        {label}
      </AppText>
    </Tap>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
