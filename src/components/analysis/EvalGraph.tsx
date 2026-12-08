import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { winPercentages } from '@/lib/analysis/summary';
import { haptic } from '@/lib/feedback';
import { CLASSIFICATION_COLORS, radius, useAppTheme } from '@/theme';
import { MoveClassification, type PositionEval } from '@/types/chess';

const MARKED: ReadonlySet<MoveClassification> = new Set([
  MoveClassification.Splendid,
  MoveClassification.Perfect,
  MoveClassification.Inaccuracy,
  MoveClassification.Mistake,
  MoveClassification.Blunder,
]);

interface Props {
  positions: PositionEval[];
  /** Selected position index; null hides the cursor (e.g. inside a variation). */
  currentPly: number | null;
  onSelect: (ply: number) => void;
  height?: number;
}

/** White's winning chances over the game. Tap or drag to jump to a move. */
export const EvalGraph = memo(function EvalGraph({ positions, currentPly, onSelect, height = 72 }: Props) {
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const values = useMemo(() => winPercentages(positions), [positions]);
  const count = values.length;

  const latest = useRef({ onSelect, width, count });
  useLayoutEffect(() => {
    latest.current = { onSelect, width, count };
  });
  const lastPly = useRef(-1);

  /** Selects the position under `x`; `end` finishes a tap or drag. */
  const select = useCallback((x: number, end: boolean) => {
    const current = latest.current;
    if (current.count >= 2 && current.width > 0 && x >= 0) {
      const ratio = Math.min(1, Math.max(0, x / current.width));
      const ply = Math.round(ratio * (current.count - 1));
      if (ply !== lastPly.current) {
        lastPly.current = ply;
        haptic('selection');
        current.onSelect(ply);
      }
    }
    if (end) lastPly.current = -1;
  }, []);

  const pan = usePanGesture({
    enabled: width > 0 && count > 1,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(select, e.x, false);
    },
    onUpdate: (e) => {
      'worklet';
      scheduleOnRN(select, e.x, false);
    },
    onFinalize: () => {
      'worklet';
      // Only ends the drag; the last position was selected while moving.
      scheduleOnRN(select, -1, true);
    },
  });
  const tap = useTapGesture({
    enabled: width > 0 && count > 1,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(select, e.x, true);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const x = (index: number) => (count > 1 ? (index / (count - 1)) * width : 0);
  const y = (value: number) => (1 - value / 100) * height;

  const area = useMemo(() => {
    if (count < 2 || !width) return '';
    const points = values.map((value, index) => {
      const px = count > 1 ? (index / (count - 1)) * width : 0;
      const py = (1 - value / 100) * height;
      return `L ${px.toFixed(1)} ${py.toFixed(1)}`;
    });
    return `M 0 ${height} ${points.join(' ')} L ${width} ${height} Z`;
  }, [values, count, width, height]);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[styles.graph, { height }]}
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Evaluation graph"
        accessibilityValue={
          currentPly !== null && count
            ? { text: `Move ${currentPly}, White ${Math.round(values[Math.min(currentPly, count - 1)] ?? 50)}%` }
            : undefined
        }
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          const base = currentPly ?? 0;
          const next = event.nativeEvent.actionName === 'increment' ? base + 1 : base - 1;
          if (next >= 0 && next < count) onSelect(next);
        }}
      >
        {width > 0 && count > 1 ? (
          <Svg width={width} height={height}>
            <Rect width={width} height={height} fill="#3A3A3C" />
            <Path d={area} fill="#EDEDED" />
            <Line
              x1={0}
              x2={width}
              y1={height / 2}
              y2={height / 2}
              stroke="#8E8E93"
              strokeWidth={1}
              strokeDasharray="3 4"
              opacity={0.7}
            />
            {positions.map((position, index) => {
              const classification = position?.moveClassification;
              if (!classification || !MARKED.has(classification)) return null;
              return (
                <Circle
                  key={index}
                  cx={x(index)}
                  cy={y(values[index])}
                  r={3.5}
                  fill={CLASSIFICATION_COLORS[classification]}
                  stroke="#FFFFFF"
                  strokeWidth={1}
                />
              );
            })}
            {currentPly !== null && currentPly < count ? (
              <>
                <Line
                  x1={x(currentPly)}
                  x2={x(currentPly)}
                  y1={0}
                  y2={height}
                  stroke={colors.accent}
                  strokeWidth={2}
                />
                <Circle cx={x(currentPly)} cy={y(values[currentPly])} r={4} fill={colors.accent} />
              </>
            ) : null}
          </Svg>
        ) : null}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  graph: {
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});
