import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/lib/feedback';
import { useAppTheme } from '@/theme';

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Called when the user lets go (or taps the track). */
  onChange: (value: number) => void;
  /** Called while dragging, for live previews. */
  onChanging?: (value: number) => void;
  accessibilityLabel: string;
  /** Spoken value, e.g. "1500 Elo". */
  formatValue?: (value: number) => string;
  /** Custom track background (fills the track), e.g. a gradient. */
  track?: ReactNode;
  trackHeight?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

const THUMB = 26;
const HEIGHT = 40;

const snap = (value: number, min: number, max: number, step: number) => {
  const stepped = Math.round((value - min) / step) * step + min;
  // Rounding errors of fractional steps (0.1 + 0.2 ...).
  const precise = Number(stepped.toFixed(6));
  return Math.min(max, Math.max(min, precise));
};

/** Horizontal slider with a draggable thumb; works with taps and drags. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  onChanging,
  accessibilityLabel,
  formatValue,
  track,
  trackHeight = 6,
  disabled,
  style,
}: SliderProps) {
  const { colors, dark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const usable = Math.max(1, width - THUMB);
  const range = max - min || 1;
  const fraction = Math.min(1, Math.max(0, (value - min) / range));

  const position = useSharedValue(0);
  const usableWidth = useSharedValue(1);
  const dragging = useSharedValue(false);

  useLayoutEffect(() => {
    usableWidth.set(usable);
    if (!dragging.get()) position.set(fraction * usable);
  }, [fraction, usable, position, usableWidth, dragging]);

  const handlers = { onChange, onChanging, min, max, step, usable };
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const lastEmitted = useRef<number | null>(null);

  // Called from the UI thread with the thumb's x position.
  const dispatch = useCallback(
    (x: number, commit: boolean) => {
      const current = latest.current;
      const raw = current.min + (x / current.usable) * (current.max - current.min);
      const next = snap(raw, current.min, current.max, current.step);
      const steps = (current.max - current.min) / current.step;
      if (next !== lastEmitted.current) {
        // Haptic ticks only when steps are coarse enough to feel.
        if (steps <= 40 && lastEmitted.current !== null) haptic('selection');
        lastEmitted.current = next;
        if (!commit) current.onChanging?.(next);
      }
      if (commit) {
        lastEmitted.current = null;
        position.set(((next - current.min) / (current.max - current.min || 1)) * current.usable);
        current.onChange(next);
      }
    },
    [position],
  );

  const pan = usePanGesture({
    enabled: !disabled && width > 0,
    activeOffsetX: [-4, 4],
    failOffsetY: [-14, 14],
    onActivate: (e) => {
      'worklet';
      dragging.set(true);
      const x = Math.min(usableWidth.get(), Math.max(0, e.x - THUMB / 2));
      position.set(x);
      scheduleOnRN(dispatch, x, false);
    },
    onUpdate: (e) => {
      'worklet';
      const x = Math.min(usableWidth.get(), Math.max(0, e.x - THUMB / 2));
      position.set(x);
      scheduleOnRN(dispatch, x, false);
    },
    onFinalize: () => {
      'worklet';
      if (!dragging.get()) return;
      dragging.set(false);
      scheduleOnRN(dispatch, position.get(), true);
    },
  });

  const tap = useTapGesture({
    enabled: !disabled && width > 0,
    onActivate: (e) => {
      'worklet';
      const x = Math.min(usableWidth.get(), Math.max(0, e.x - THUMB / 2));
      position.set(x);
      scheduleOnRN(dispatch, x, true);
    },
  });

  const gesture = useCompetingGestures(pan, tap);

  const thumbStyle = useAnimatedStyle(() => {
    'worklet';
    return { transform: [{ translateX: position.get() }] };
  });
  const fillStyle = useAnimatedStyle(() => {
    'worklet';
    return { width: position.get() };
  });

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  const onAccessibilityAction = (event: AccessibilityActionEvent) => {
    const delta = event.nativeEvent.actionName === 'increment' ? step : -step;
    const next = snap(value + delta, min, max, step);
    if (next !== value) onChange(next);
  };

  const trackTop = (HEIGHT - trackHeight) / 2;

  return (
    <GestureDetector gesture={gesture}>
      <View
        onLayout={onLayout}
        style={[styles.container, disabled ? styles.disabled : null, style]}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: value, text: formatValue?.(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={onAccessibilityAction}
      >
        <View
          style={[
            styles.track,
            {
              top: trackTop,
              height: trackHeight,
              borderRadius: trackHeight / 2,
              backgroundColor: colors.surfaceAlt,
            },
          ]}
        >
          {track}
        </View>
        {track ? null : (
          <Animated.View
            style={[
              styles.fill,
              { top: trackTop, height: trackHeight, borderRadius: trackHeight / 2, backgroundColor: colors.accent },
              fillStyle,
            ]}
          />
        )}
        {width > 0 ? (
          <Animated.View
            style={[
              styles.thumb,
              { backgroundColor: '#FFFFFF', borderColor: dark ? 'transparent' : 'rgba(0,0,0,0.06)' },
              thumbStyle,
            ]}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    height: HEIGHT,
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.45,
  },
  track: {
    position: 'absolute',
    left: THUMB / 2,
    right: THUMB / 2,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: THUMB / 2,
  },
  thumb: {
    position: 'absolute',
    top: (HEIGHT - THUMB) / 2,
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 1px 4px rgba(0,0,0,0.28)',
  },
});
