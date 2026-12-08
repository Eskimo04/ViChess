import { StyleSheet, View } from 'react-native';

import { haptic } from '@/lib/feedback';
import { radius, useAppTheme } from '@/theme';
import { Icon } from './Icon';
import { Tap } from './Tap';
import { AppText } from './Text';

interface Props {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  accessibilityLabel: string;
}

/** Compact − value + control. */
export function Stepper({ value, min, max, step = 1, onChange, format, accessibilityLabel }: Props) {
  const { colors } = useAppTheme();
  const change = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next === value) return;
    haptic('selection');
    onChange(next);
  };
  const label = format ? format(value) : String(value);
  return (
    <View
      style={[styles.row, { backgroundColor: colors.surfaceAlt }]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min, max, now: value, text: label }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => change(event.nativeEvent.actionName === 'increment' ? step : -step)}
    >
      <Tap
        onPress={() => change(-step)}
        disabled={value <= min}
        style={styles.button}
        accessibilityLabel={`Decrease ${accessibilityLabel}`}
        borderless
      >
        <Icon ios="minus" md="remove" size={15} color={colors.text} weight="semibold" />
      </Tap>
      <AppText variant="headline" style={styles.value} numberOfLines={1}>
        {label}
      </AppText>
      <Tap
        onPress={() => change(step)}
        disabled={value >= max}
        style={styles.button}
        accessibilityLabel={`Increase ${accessibilityLabel}`}
        borderless
      >
        <Icon ios="plus" md="add" size={15} color={colors.text} weight="semibold" />
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm + 2,
    height: 34,
  },
  button: {
    width: 36,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    minWidth: 40,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
