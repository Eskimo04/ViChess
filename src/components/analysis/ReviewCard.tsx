import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { AppText } from '@/components/ui/Text';
import { radius, spacing, useAppTheme } from '@/theme';

interface Props {
  running: boolean;
  progress: number;
  error?: string;
  depth: number;
  engineLabel: string;
  onStart: () => void;
  onCancel: () => void;
}

/** Call to action before a game is reviewed, then the review's progress. */
export function ReviewCard({ running, progress, error, depth, engineLabel, onStart, onCancel }: Props) {
  const { colors } = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const fillWidth = (trackWidth * Math.max(2, Math.min(100, progress))) / 100;
  const fillStyle = useAnimatedStyle(() => {
    'worklet';
    return { width: withTiming(fillWidth, { duration: 250 }) };
  });

  if (running) {
    return (
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.row}>
          <AppText variant="headline" style={styles.flex}>
            Reviewing the game…
          </AppText>
          <AppText variant="subhead" tone="secondary">
            {Math.round(progress)}%
          </AppText>
        </View>
        <View
          style={[styles.track, { backgroundColor: colors.surfaceAlt }]}
          onLayout={(event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width)}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress) }}
        >
          <Animated.View style={[styles.fill, { backgroundColor: colors.accent }, fillStyle]} />
        </View>
        <View style={styles.row}>
          <AppText variant="footnote" tone="secondary" style={styles.flex}>
            {engineLabel} · depth {depth}. You can keep browsing the moves.
          </AppText>
          <Button title="Cancel" variant="plain" size="sm" onPress={onCancel} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <Icon ios="sparkle.magnifyingglass" md="troubleshoot" size={20} color={colors.accent} />
        </View>
        <View style={styles.flex}>
          <AppText variant="headline">Review this game</AppText>
          <AppText variant="footnote" tone="secondary">
            Accuracy, best moves and mistakes for both players, computed on this device.
          </AppText>
        </View>
      </View>
      {error ? (
        <AppText variant="footnote" tone="danger">
          {error}
        </AppText>
      ) : null}
      <Button
        title={error ? 'Try again' : 'Start review'}
        icon={{ ios: 'play.fill', md: 'play_arrow' }}
        onPress={onStart}
        block
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
