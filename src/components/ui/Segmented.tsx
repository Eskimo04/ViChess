import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { haptic } from '@/lib/feedback';
import { useAppTheme } from '@/theme';
import { Tap } from './Tap';
import { AppText } from './Text';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}

/** Segmented control with a sliding thumb. */
export function Segmented<T extends string>({ options, value, onChange, style, size = 'md' }: Props<T>) {
  const { colors, dark } = useAppTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const segment = options.length ? (width - 4) / options.length : 0;

  const thumbStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      width: segment,
      transform: [{ translateX: withTiming(index * segment, { duration: 180, easing: Easing.out(Easing.cubic) }) }],
    };
  });

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const height = size === 'sm' ? 30 : 34;

  return (
    <View
      onLayout={onLayout}
      accessibilityRole="tablist"
      style={[styles.track, { backgroundColor: colors.surfaceAlt, height }, style]}
    >
      {width > 0 ? (
        <Animated.View
          style={[
            styles.thumb,
            { backgroundColor: dark ? colors.surfaceRaised : colors.surface, height: height - 4 },
            dark ? styles.thumbDark : styles.thumbLight,
            thumbStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Tap
            key={option.value}
            ripple={false}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              haptic('selection');
              onChange(option.value);
            }}
            style={styles.segment}
          >
            <AppText
              variant={size === 'sm' ? 'caption' : 'subhead'}
              weight={active ? '700' : '500'}
              tone={active ? 'primary' : 'secondary'}
              numberOfLines={1}
            >
              {option.label}
            </AppText>
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
  },
  thumb: {
    position: 'absolute',
    top: 2,
    left: 2,
    borderRadius: 8,
  },
  thumbLight: {
    boxShadow: '0 1px 3px rgba(0,0,0,0.14)',
  },
  thumbDark: {
    boxShadow: '0 1px 3px rgba(0,0,0,0.4)',
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});
