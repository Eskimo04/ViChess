import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Board } from '@/components/board/Board';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListSection, SwitchRow } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Slider } from '@/components/ui/Slider';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { haptic } from '@/lib/feedback';
import { useSettings } from '@/state/settings';
import { AppThemeContext, radius, spacing, useAppTheme } from '@/theme';
import { BOARD_THEMES, getBoardColors, getBoardTheme } from '@/theme/boards';
import { rotateHue } from '@/theme/palettes';
import { getPieceImage, PIECE_SET_IDS, pieceSetName } from '@/theme/pieces';

// After 1.e4 e5 2.Nf3 Nc6 3.Bb5 a6
const PREVIEW_FEN = 'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4';
const PREVIEW_LAST_MOVE = { from: 'a7', to: 'a6' };
const HUE_STOPS = [-180, -135, -90, -45, 0, 45, 90, 135, 180];

export default function BoardSettingsScreen() {
  const theme = useAppTheme();
  const { colors } = theme;
  const { width } = useWindowDimensions();
  const boardTheme = useSettings((s) => s.boardTheme);
  const boardHue = useSettings((s) => s.boardHue);
  const pieceSet = useSettings((s) => s.pieceSet);
  const showCoordinates = useSettings((s) => s.showCoordinates);
  const animateMoves = useSettings((s) => s.animateMoves);
  const showLegalMoves = useSettings((s) => s.showLegalMoves);
  const set = useSettings((s) => s.set);

  // Hue while the slider is dragged, before it is saved.
  const [draftHue, setDraftHue] = useState<number | null>(null);
  const hue = draftHue ?? boardHue;
  const previewTheme =
    draftHue === null ? theme : { ...theme, board: getBoardColors(boardTheme, draftHue) };

  const boardSize = Math.min(width - spacing.lg * 2, 360);
  const baseDark = getBoardTheme(boardTheme).dark;

  return (
    <ScrollScreen>
      <View style={styles.preview}>
        <AppThemeContext value={previewTheme}>
          <Board
            fen={PREVIEW_FEN}
            size={boardSize}
            lastMove={PREVIEW_LAST_MOVE}
            arrows={[{ from: 'b5', to: 'c6', color: colors.accent }]}
          />
        </AppThemeContext>
      </View>

      <ListSection
        title="Board"
        footer={boardHue !== 0 ? 'Swatches show each board without the hue shift below.' : undefined}
      >
        <View style={styles.boardGrid}>
          {BOARD_THEMES.map((item) => {
            const selected = item.id === boardTheme;
            // Swatches keep their own colors so the names match; the
            // preview above shows the hue shift.
            const { light, dark } = item;
            return (
              <Tap
                key={item.id}
                ripple={false}
                onPress={() => {
                  haptic('selection');
                  set({ boardTheme: item.id });
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={item.name}
                style={styles.boardTile}
              >
                <View
                  style={[
                    styles.boardSwatch,
                    { borderColor: selected ? colors.accent : 'transparent' },
                  ]}
                >
                  <View style={styles.swatchRow}>
                    <View style={[styles.swatchCell, { backgroundColor: light }]} />
                    <View style={[styles.swatchCell, { backgroundColor: dark }]} />
                  </View>
                  <View style={styles.swatchRow}>
                    <View style={[styles.swatchCell, { backgroundColor: dark }]} />
                    <View style={[styles.swatchCell, { backgroundColor: light }]} />
                  </View>
                </View>
                <AppText
                  variant="caption"
                  tone={selected ? 'primary' : 'secondary'}
                  weight={selected ? '700' : '500'}
                  numberOfLines={1}
                >
                  {item.name}
                </AppText>
              </Tap>
            );
          })}
        </View>
      </ListSection>

      <ListSection
        title="Hue"
        action={
          boardHue !== 0 ? (
            <Button title="Reset" variant="plain" size="sm" onPress={() => set({ boardHue: 0 })} />
          ) : undefined
        }
        footer="Shifts the colors of the board."
      >
        <View style={styles.hueRow}>
          <Slider
            value={hue}
            min={-180}
            max={180}
            step={5}
            onChanging={setDraftHue}
            onChange={(value) => {
              set({ boardHue: value });
              setDraftHue(null);
            }}
            accessibilityLabel="Board hue"
            formatValue={(value) => `${value} degrees`}
            trackHeight={12}
            track={
              <Svg width="100%" height="100%" preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id="vichess-board-hue" x1="0" y1="0" x2="1" y2="0">
                    {HUE_STOPS.map((stop, index) => (
                      <Stop
                        key={stop}
                        offset={index / (HUE_STOPS.length - 1)}
                        stopColor={rotateHue(baseDark, stop)}
                      />
                    ))}
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#vichess-board-hue)" />
              </Svg>
            }
            style={styles.flex}
          />
          <AppText variant="subhead" tone="secondary" style={styles.hueValue}>
            {hue > 0 ? `+${hue}°` : `${hue}°`}
          </AppText>
        </View>
      </ListSection>

      <ListSection title="Pieces">
        <View style={styles.pieceGrid}>
          {PIECE_SET_IDS.map((id, index) => {
            const selected = id === pieceSet;
            return (
              <Tap
                key={id}
                ripple={false}
                onPress={() => {
                  haptic('selection');
                  set({ pieceSet: id });
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={pieceSetName(id)}
                style={styles.pieceTile}
              >
                <View
                  style={[
                    styles.pieceSwatch,
                    {
                      backgroundColor: index % 2 ? theme.board.dark : theme.board.light,
                      borderColor: selected ? colors.accent : 'transparent',
                    },
                  ]}
                >
                  <Image source={getPieceImage(id, 'wN')} style={styles.pieceImage} contentFit="contain" />
                  <Image source={getPieceImage(id, 'bQ')} style={styles.pieceImage} contentFit="contain" />
                  {selected ? (
                    <View style={[styles.pieceCheck, { backgroundColor: colors.accent }]}>
                      <Icon ios="checkmark" md="check" size={10} color={colors.accentText} weight="bold" />
                    </View>
                  ) : null}
                </View>
                <AppText
                  variant="caption"
                  tone={selected ? 'primary' : 'secondary'}
                  weight={selected ? '700' : '500'}
                  numberOfLines={1}
                >
                  {pieceSetName(id)}
                </AppText>
              </Tap>
            );
          })}
        </View>
      </ListSection>

      <ListSection title="Display">
        <SwitchRow
          title="Coordinates"
          subtitle="Files and ranks on the board edge"
          value={showCoordinates}
          onValueChange={(value) => set({ showCoordinates: value })}
        />
        <SwitchRow
          title="Move animation"
          subtitle="Pieces slide to their new square"
          value={animateMoves}
          onValueChange={(value) => set({ animateMoves: value })}
        />
        <SwitchRow
          title="Legal move hints"
          subtitle="Dots on the squares a selected piece can go to"
          value={showLegalMoves}
          onValueChange={(value) => set({ showLegalMoves: value })}
        />
      </ListSection>
    </ScrollScreen>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
  boardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    rowGap: spacing.md,
  },
  boardTile: {
    width: '25%',
    alignItems: 'center',
    gap: 6,
  },
  boardSwatch: {
    width: 58,
    height: 58,
    borderRadius: radius.sm + 2,
    borderWidth: 2.5,
    padding: 2,
    overflow: 'hidden',
  },
  swatchRow: {
    flex: 1,
    flexDirection: 'row',
  },
  swatchCell: {
    flex: 1,
  },
  hueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  hueValue: {
    minWidth: 44,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  pieceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    rowGap: spacing.md,
  },
  pieceTile: {
    width: '25%',
    alignItems: 'center',
    gap: 6,
  },
  pieceSwatch: {
    width: 66,
    height: 44,
    borderRadius: radius.sm + 2,
    borderWidth: 2.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pieceImage: {
    width: 28,
    height: 28,
  },
  pieceCheck: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
