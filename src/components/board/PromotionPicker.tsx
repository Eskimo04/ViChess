import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { getPieceImage, type PieceCode } from '@/theme/pieces';
import { promotionChoices, type Orientation } from './geometry';

interface Props {
  square: string;
  color: 'w' | 'b';
  orientation: Orientation;
  squareSize: number;
  pieceSet: string;
}

/** Visual only: the board resolves taps on it (see Board). */
export const PromotionPicker = memo(function PromotionPicker({
  square,
  color,
  orientation,
  squareSize,
  pieceSet,
}: Props) {
  const inner = Math.round(squareSize * 0.9);
  return (
    <Animated.View
      entering={FadeIn.duration(120)}
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.scrim]}
    >
      {promotionChoices(square, orientation, squareSize).map(({ piece, x, y }) => (
        <View
          key={piece}
          style={[styles.choice, { left: x, top: y, width: squareSize, height: squareSize }]}
        >
          <View style={[styles.disc, { width: inner, height: inner, borderRadius: inner / 2 }]}>
            <Image
              source={getPieceImage(pieceSet, `${color}${piece.toUpperCase()}` as PieceCode)}
              style={{ width: inner * 0.92, height: inner * 0.92 }}
              contentFit="contain"
            />
          </View>
        </View>
      ))}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  scrim: {
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  choice: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250,250,252,0.95)',
    boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
  },
});
