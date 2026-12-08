import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { AppText } from '@/components/ui/Text';
import type { ResultStats } from '@/lib/insights/insights';
import { spacing, useAppTheme } from '@/theme';

/** Small line chart of a trend (rating, accuracy). */
export function Sparkline({
  points,
  height = 64,
  format = (value) => String(Math.round(value)),
}: {
  points: { t: number; value: number }[];
  height?: number;
  format?: (value: number) => string;
}) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 4;
  const x = (i: number) => (points.length > 1 ? pad + (i / (points.length - 1)) * (width - pad * 2) : width / 2);
  const y = (value: number) => pad + (1 - (value - min) / span) * (height - pad * 2);
  const path = points.map((point, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];

  return (
    <View>
      <View
        style={{ height }}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        accessibilityLabel={`From ${format(points[0]?.value ?? 0)} to ${format(last?.value ?? 0)}`}
      >
        {width > 0 && points.length ? (
          <Svg width={width} height={height}>
            <Line x1={0} x2={width} y1={y(min)} y2={y(min)} stroke={colors.separator} strokeWidth={1} />
            <Line x1={0} x2={width} y1={y(max)} y2={y(max)} stroke={colors.separator} strokeWidth={1} />
            <Path d={path} stroke={colors.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
            {last ? <Circle cx={x(points.length - 1)} cy={y(last.value)} r={3.5} fill={colors.accent} /> : null}
          </Svg>
        ) : null}
      </View>
      <View style={styles.legend}>
        <AppText variant="caption" tone="tertiary">
          {`Low ${format(min)} · High ${format(max)}`}
        </AppText>
        <AppText variant="caption" weight="700">
          {last ? format(last.value) : ''}
        </AppText>
      </View>
    </View>
  );
}

/** Wins / draws / losses as a bar. */
export function ScoreBar({ stats, height = 8 }: { stats: ResultStats; height?: number }) {
  const { colors } = useAppTheme();
  const parts = [
    { key: 'w', value: stats.wins, color: colors.success },
    { key: 'd', value: stats.draws, color: colors.textTertiary },
    { key: 'l', value: stats.losses, color: colors.danger },
  ].filter((part) => part.value > 0);
  return (
    <View style={[styles.bar, { height, borderRadius: height / 2, backgroundColor: colors.surfaceAlt }]}>
      {parts.map((part) => (
        <View key={part.key} style={{ flex: part.value, backgroundColor: part.color }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
  },
  bar: {
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 1,
  },
});
