import type { Square } from 'chess.js';
import { Image } from 'expo-image';
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/lib/feedback';
import { useSettings } from '@/state/settings';
import { useAppTheme } from '@/theme';
import { getPieceImage, type PieceCode } from '@/theme/pieces';
import type { MoveClassification } from '@/types/chess';
import { Arrows, type BoardArrow } from './Arrows';
import { BoardBadge } from './ClassificationBadge';
import {
  FILES,
  getLegalInfo,
  initialPieces,
  parsePlacement,
  pointToSquare,
  promotionChoiceAt,
  reconcilePieces,
  squareToPoint,
  type Orientation,
  type PromotionPiece,
} from './geometry';
import { PromotionPicker } from './PromotionPicker';

export type { BoardArrow, Orientation, PromotionPiece };

export interface BoardMove {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
}

export interface BoardProps {
  fen: string;
  /** Width of the board in points; rounded down to a multiple of 8. */
  size: number;
  orientation?: Orientation;
  /** Lets the user move pieces by tapping or dragging. */
  interactive?: boolean;
  /** Only this side can move. Defaults to the side to move. */
  playerColor?: 'w' | 'b';
  /** Called with legal moves only. The board shows the move once `fen` changes. */
  onMove?: (move: BoardMove) => void;
  lastMove?: { from: string; to: string } | null;
  arrows?: BoardArrow[];
  /** Extra square colors (hints, mistakes, ...). */
  squareTints?: Partial<Record<string, string>>;
  badge?: { square: string; classification: MoveClassification } | null;
  /** Defaults to the user's setting. */
  showCoordinates?: boolean;
  /** Defaults to the user's setting. */
  animate?: boolean;
}

const TIMING = { duration: 170, easing: Easing.out(Easing.cubic) };
const IS_WEB = Platform.OS === 'web';

type DownAction = 'none' | 'select' | 'move' | 'deselect' | 'promotion';

interface Interaction {
  action: DownAction;
  square: Square | null;
  wasSelected: boolean;
  activated: boolean;
  dragFrom: Square | null;
  dragFen: string | null;
}

interface Handlers {
  down: (x: number, y: number) => void;
  dragStart: () => void;
  up: (x: number, y: number, canceled: boolean) => void;
}

type GestureKind = 'down' | 'drag' | 'up';

export const Board = memo(function Board({
  fen,
  size,
  orientation = 'w',
  interactive = false,
  playerColor,
  onMove,
  lastMove,
  arrows,
  squareTints,
  badge,
  showCoordinates,
  animate,
}: BoardProps) {
  const theme = useAppTheme();
  const coordinatesSetting = useSettings((s) => s.showCoordinates);
  const animateSetting = useSettings((s) => s.animateMoves);
  const showHints = useSettings((s) => s.showLegalMoves);
  const coordinates = showCoordinates ?? coordinatesSetting;
  const animated = animate ?? animateSetting;

  const sq = Math.max(1, Math.floor(size / 8));
  const boardSize = sq * 8;

  const placement = useMemo(() => parsePlacement(fen), [fen]);
  const legal = useMemo(() => getLegalInfo(fen), [fen]);

  const [prevFen, setPrevFen] = useState(fen);
  const [version, setVersion] = useState(0);
  const [pieces, setPieces] = useState(() => initialPieces(placement));
  /** Square of a piece the user dropped: it appears there without sliding. */
  const [pendingDrop, setPendingDrop] = useState<Square | null>(null);
  const [noSlideSquare, setNoSlideSquare] = useState<Square | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [drag, setDrag] = useState<{ from: Square; code: PieceCode } | null>(null);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square; color: 'w' | 'b' } | null>(
    null,
  );

  if (fen !== prevFen) {
    setPrevFen(fen);
    setVersion(version + 1);
    setPieces(reconcilePieces(pieces, placement, version + 1));
    setNoSlideSquare(pendingDrop);
    setPendingDrop(null);
    setSelected(null);
    setDrag(null);
    setPromotion(null);
  }

  const canMove =
    interactive && legal.targets.size > 0 && (playerColor === undefined || playerColor === legal.turn);
  const selectedSquare = canMove ? selected : null;

  // ---- gestures --------------------------------------------------------------------

  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const dragging = useSharedValue(false);
  const interaction = useRef<Interaction>({
    action: 'none',
    square: null,
    wasSelected: false,
    activated: false,
    dragFrom: null,
    dragFen: null,
  });

  const isTarget = (from: Square, to: Square) =>
    !!legal.targets.get(from)?.some((target) => target.to === to);

  const tryMove = (from: Square, to: Square, dropped: boolean): boolean => {
    const target = legal.targets.get(from)?.find((t) => t.to === to);
    if (!target) return false;
    setSelected(null);
    if (dropped) setPendingDrop(to);
    if (target.promotion) {
      setPromotion({ from, to, color: legal.turn });
      return true;
    }
    onMove?.({ from, to });
    return true;
  };

  const handlers: Handlers = {
    down: (x, y) => {
      const it = interaction.current;
      const square = pointToSquare(x, y, orientation, sq);
      it.activated = false;
      it.dragFrom = null;
      it.square = square;
      it.wasSelected = false;
      if (pendingDrop && !promotion) setPendingDrop(null);
      if (promotion) {
        it.action = 'promotion';
        return;
      }
      if (!square || !canMove) {
        it.action = 'none';
        return;
      }
      if (selectedSquare && isTarget(selectedSquare, square)) {
        it.action = 'move';
        return;
      }
      const code = placement.get(square);
      if (code && code[0] === legal.turn) {
        it.action = 'select';
        it.wasSelected = selectedSquare === square;
        if (!it.wasSelected) setSelected(square);
        return;
      }
      it.action = 'deselect';
    },
    dragStart: () => {
      const it = interaction.current;
      it.activated = true;
      if (it.action !== 'select' || !it.square) return;
      const code = placement.get(it.square);
      if (!code) return;
      it.dragFrom = it.square;
      it.dragFen = fen;
      dragging.set(true);
      setDrag({ from: it.square, code });
      haptic('selection');
    },
    up: (x, y, canceled) => {
      const it = interaction.current;
      const square = pointToSquare(x, y, orientation, sq);
      dragging.set(false);

      if (it.action === 'promotion') {
        if (it.activated || !promotion) return;
        const piece = promotionChoiceAt(x, y, promotion.to, orientation, sq);
        setPromotion(null);
        if (!piece) {
          setPendingDrop(null);
          return;
        }
        onMove?.({ from: promotion.from, to: promotion.to, promotion: piece });
        return;
      }

      if (it.dragFrom) {
        const from = it.dragFrom;
        it.dragFrom = null;
        setDrag(null);
        // Dropped back on its square: keep it selected, like a tap.
        if (canceled || it.dragFen !== fen || !square || square === from) return;
        if (!tryMove(from, square, true)) {
          setSelected(null);
          haptic('warning');
        }
        return;
      }

      // A swipe that didn't pick anything up.
      if (it.activated) return;

      if (it.action === 'move' && selectedSquare && it.square) {
        tryMove(selectedSquare, it.square, false);
      } else if (it.action === 'select' && it.wasSelected) {
        setSelected(null);
      } else if (it.action === 'deselect') {
        setSelected(null);
      }
    },
  };

  // The gesture runs on the UI thread and calls back through a stable
  // function, so it always reaches the handlers of the latest render.
  const latest = useRef<Handlers>(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  const dispatch = useCallback((kind: GestureKind, x: number, y: number, canceled: boolean) => {
    const current = latest.current;
    if (kind === 'down') current.down(x, y);
    else if (kind === 'drag') current.dragStart();
    else current.up(x, y, canceled);
  }, []);

  const pan = usePanGesture({
    enabled: interactive,
    minDistance: IS_WEB ? 3 : 6,
    onBegin: (e) => {
      'worklet';
      scheduleOnRN(dispatch, 'down', e.x, e.y, false);
    },
    onActivate: (e) => {
      'worklet';
      dragX.set(e.x);
      dragY.set(e.y);
      scheduleOnRN(dispatch, 'drag', e.x, e.y, false);
    },
    onUpdate: (e) => {
      'worklet';
      dragX.set(e.x);
      dragY.set(e.y);
    },
    onFinalize: (e) => {
      'worklet';
      scheduleOnRN(dispatch, 'up', e.x, e.y, e.canceled);
    },
  });

  // ---- drag visuals ----------------------------------------------------------------

  const ghostSize = IS_WEB ? sq : Math.round(sq * 1.5);
  const lift = IS_WEB ? 0 : sq * 0.7;
  const ghostStyle = useAnimatedStyle(() => {
    'worklet';
    return {
      transform: [
        { translateX: dragX.get() - ghostSize / 2 },
        { translateY: dragY.get() - ghostSize / 2 - lift },
      ],
    };
  });
  const hoverStyle = useAnimatedStyle(() => {
    'worklet';
    const col = Math.floor(dragX.get() / sq);
    const row = Math.floor(dragY.get() / sq);
    const inside = dragging.get() && col >= 0 && col < 8 && row >= 0 && row < 8;
    return {
      opacity: inside ? 1 : 0,
      transform: [{ translateX: (col - 0.5) * sq }, { translateY: (row - 0.5) * sq }],
    };
  });

  // ---- highlights ------------------------------------------------------------------

  const { board } = theme;
  const tints: { square: string; color: string }[] = [];
  if (lastMove) {
    tints.push({ square: lastMove.from, color: board.lastMove }, { square: lastMove.to, color: board.lastMove });
  }
  if (squareTints) {
    for (const [square, color] of Object.entries(squareTints)) {
      if (color) tints.push({ square, color });
    }
  }
  const hintFrom = drag?.from ?? selectedSquare;
  if (hintFrom) tints.push({ square: hintFrom, color: board.selected });
  const hints = hintFrom && showHints ? (legal.targets.get(hintFrom) ?? []) : [];

  return (
    <GestureDetector gesture={pan}>
      <View
        collapsable={false}
        accessibilityRole="image"
        accessibilityLabel="Chess board"
        style={{ width: boardSize, height: boardSize }}
      >
        <Squares
          light={board.light}
          dark={board.dark}
          onLight={board.onLight}
          onDark={board.onDark}
          orientation={orientation}
          squareSize={sq}
          showCoordinates={coordinates}
        />

        {tints.map(({ square, color }, index) => {
          const point = squareToPoint(square, orientation, sq);
          return (
            <View
              key={`${square}${index}`}
              pointerEvents="none"
              style={[styles.abs, { left: point.x, top: point.y, width: sq, height: sq, backgroundColor: color }]}
            />
          );
        })}

        {legal.check ? (
          <CheckGlow square={legal.check} orientation={orientation} squareSize={sq} color={board.check} />
        ) : null}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.hover,
            { width: sq * 2, height: sq * 2, borderRadius: sq, backgroundColor: board.moveDot },
            hoverStyle,
          ]}
        />

        {hints.map((target) => {
          const point = squareToPoint(target.to, orientation, sq);
          return target.capture ? (
            <View
              key={target.to}
              pointerEvents="none"
              style={[
                styles.abs,
                {
                  left: point.x,
                  top: point.y,
                  width: sq,
                  height: sq,
                  borderRadius: sq / 2,
                  borderWidth: Math.max(2, sq * 0.09),
                  borderColor: board.moveDot,
                },
              ]}
            />
          ) : (
            <View
              key={target.to}
              pointerEvents="none"
              style={[
                styles.abs,
                {
                  left: point.x + sq * 0.34,
                  top: point.y + sq * 0.34,
                  width: sq * 0.32,
                  height: sq * 0.32,
                  borderRadius: sq * 0.16,
                  backgroundColor: board.moveDot,
                },
              ]}
            />
          );
        })}

        {pieces.map((piece) => (
          <PieceView
            key={piece.id}
            code={piece.code}
            pieceSet={theme.pieceSet}
            square={piece.square}
            orientation={orientation}
            squareSize={sq}
            animate={animated && piece.square !== noSlideSquare}
            faded={drag?.from === piece.square}
          />
        ))}

        {arrows?.length ? <Arrows arrows={arrows} orientation={orientation} squareSize={sq} /> : null}

        {badge ? (
          <BoardBadge
            key={`${badge.square}${badge.classification}`}
            square={badge.square}
            classification={badge.classification}
            orientation={orientation}
            squareSize={sq}
          />
        ) : null}

        {drag ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.ghost, { width: ghostSize, height: ghostSize }, ghostStyle]}
          >
            <Image source={getPieceImage(theme.pieceSet, drag.code)} style={styles.fill} contentFit="contain" />
          </Animated.View>
        ) : null}

        {promotion ? (
          <PromotionPicker
            square={promotion.to}
            color={promotion.color}
            orientation={orientation}
            squareSize={sq}
            pieceSet={theme.pieceSet}
          />
        ) : null}
      </View>
    </GestureDetector>
  );
});

// ---- squares -------------------------------------------------------------------------

interface SquaresProps {
  light: string;
  dark: string;
  onLight: string;
  onDark: string;
  orientation: Orientation;
  squareSize: number;
  showCoordinates: boolean;
}

const Squares = memo(function Squares({
  light,
  dark,
  onLight,
  onDark,
  orientation,
  squareSize,
  showCoordinates,
}: SquaresProps) {
  const fontSize = Math.max(8, Math.round(squareSize * 0.2));
  const rows = [];
  for (let row = 0; row < 8; row++) {
    const cells = [];
    for (let col = 0; col < 8; col++) {
      const file = orientation === 'w' ? col : 7 - col;
      const rank = orientation === 'w' ? 7 - row : row;
      const isLight = (file + rank) % 2 === 1;
      const color = isLight ? onLight : onDark;
      cells.push(
        <View key={col} style={[styles.cell, { backgroundColor: isLight ? light : dark }]}>
          {showCoordinates && col === 0 ? (
            <Text allowFontScaling={false} style={[styles.rank, { color, fontSize }]}>
              {rank + 1}
            </Text>
          ) : null}
          {showCoordinates && row === 7 ? (
            <Text allowFontScaling={false} style={[styles.file, { color, fontSize }]}>
              {FILES[file]}
            </Text>
          ) : null}
        </View>,
      );
    }
    rows.push(
      <View key={row} style={styles.row}>
        {cells}
      </View>,
    );
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.squares]}>
      {rows}
    </View>
  );
});

// ---- pieces --------------------------------------------------------------------------

interface PieceViewProps {
  code: PieceCode;
  pieceSet: string;
  square: Square;
  orientation: Orientation;
  squareSize: number;
  animate: boolean;
  faded: boolean;
}

const PieceView = memo(function PieceView({
  code,
  pieceSet,
  square,
  orientation,
  squareSize,
  animate,
  faded,
}: PieceViewProps) {
  const start = squareToPoint(square, orientation, squareSize);
  const x = useSharedValue(start.x);
  const y = useSharedValue(start.y);
  const last = useRef({ square, orientation, squareSize });

  useLayoutEffect(() => {
    const target = squareToPoint(square, orientation, squareSize);
    const prev = last.current;
    // Slide only when the piece moved, not when the board flipped or resized.
    const slide =
      animate &&
      prev.square !== square &&
      prev.orientation === orientation &&
      prev.squareSize === squareSize;
    last.current = { square, orientation, squareSize };
    if (slide) {
      x.set(withTiming(target.x, TIMING));
      y.set(withTiming(target.y, TIMING));
    } else {
      x.set(target.x);
      y.set(target.y);
    }
  }, [square, orientation, squareSize, animate, x, y]);

  const style = useAnimatedStyle(() => {
    'worklet';
    return { transform: [{ translateX: x.get() }, { translateY: y.get() }] };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.piece, { width: squareSize, height: squareSize, opacity: faded ? 0.35 : 1 }, style]}
    >
      <Image source={getPieceImage(pieceSet, code)} style={styles.fill} contentFit="contain" />
    </Animated.View>
  );
});

// ---- check ---------------------------------------------------------------------------

const CheckGlow = memo(function CheckGlow({
  square,
  orientation,
  squareSize,
  color,
}: {
  square: string;
  orientation: Orientation;
  squareSize: number;
  color: string;
}) {
  const point = squareToPoint(square, orientation, squareSize);
  return (
    <Svg
      width={squareSize}
      height={squareSize}
      pointerEvents="none"
      style={[styles.abs, { left: point.x, top: point.y }]}
    >
      <Defs>
        <RadialGradient id="vichess-check" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={1} />
          <Stop offset="0.45" stopColor={color} stopOpacity={0.85} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={squareSize} height={squareSize} fill="url(#vichess-check)" />
    </Svg>
  );
});

const styles = StyleSheet.create({
  squares: {
    borderRadius: 3,
    overflow: 'hidden',
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
  },
  rank: {
    position: 'absolute',
    top: 1,
    left: 2,
    fontWeight: '700',
    includeFontPadding: false,
  },
  file: {
    position: 'absolute',
    bottom: 0,
    right: 2,
    fontWeight: '700',
    includeFontPadding: false,
  },
  abs: {
    position: 'absolute',
  },
  hover: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  piece: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  fill: {
    width: '100%',
    height: '100%',
  },
  ghost: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 10,
  },
});
