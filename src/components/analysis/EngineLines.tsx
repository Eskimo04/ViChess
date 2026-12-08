import { memo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import { getLineEvalLabel, uciLineToSan } from '@/lib/chess';
import { radius, spacing, useAppTheme } from '@/theme';
import type { LineEval } from '@/types/chess';

const MAX_PLIES = 14;

/** "12. Nf3 Nc6 13. Bb5" (or "12… Nc6 13. Bb5" with Black to move). */
export const formatSanLine = (fen: string, sans: string[]): string => {
  const parts = fen.split(' ');
  let fullMove = Number(parts[5]) || 1;
  let white = parts[1] !== 'b';
  const tokens: string[] = [];
  sans.forEach((san, index) => {
    if (white) tokens.push(`${fullMove}.`);
    else if (index === 0) tokens.push(`${fullMove}…`);
    tokens.push(san);
    if (!white) fullMove++;
    white = !white;
  });
  return tokens.join(' ');
};

/** Whether a line favors White (for the color of its score chip). */
const whiteBetter = (line: LineEval) =>
  line.mate !== undefined ? line.mate > 0 : (line.cp ?? 0) >= 0;

interface Props {
  fen: string;
  lines: LineEval[];
  multiPv: number;
  /** Search still running. */
  running: boolean;
  engineLabel: string;
  /** Shown instead of the lines, e.g. when the engine is unavailable. */
  message?: string;
  onPlayMove: (uci: string) => void;
}

/** Best lines of the engine for the position; tapping a line plays its first move. */
export const EngineLines = memo(function EngineLines({
  fen,
  lines,
  multiPv,
  running,
  engineLabel,
  message,
  onPlayMove,
}: Props) {
  const { colors } = useAppTheme();
  const depth = lines.length ? Math.max(...lines.map((line) => line.depth)) : 0;
  const rows = lines.filter((line) => line.pv.length).slice(0, multiPv);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <AppText variant="footnote" tone="secondary" weight="600" numberOfLines={1} style={styles.headerText}>
          {engineLabel}
          {depth ? ` · depth ${depth}` : ''}
        </AppText>
        {running ? <ActivityIndicator size="small" color={colors.textTertiary} /> : null}
      </View>
      {message ? (
        <AppText variant="footnote" tone="secondary" style={styles.message}>
          {message}
        </AppText>
      ) : rows.length ? (
        rows.map((line, index) => {
          const sans = uciLineToSan(fen, line.pv.slice(0, MAX_PLIES));
          const good = whiteBetter(line);
          return (
            <Tap
              key={`${line.multiPv}-${index}`}
              onPress={() => onPlayMove(line.pv[0])}
              accessibilityRole="button"
              accessibilityLabel={`Line ${index + 1}, ${getLineEvalLabel(line)}: ${sans.join(' ')}. Plays ${sans[0]}.`}
              style={[styles.row, index > 0 ? { borderTopColor: colors.separator } : styles.firstRow]}
            >
              <View style={[styles.score, { backgroundColor: good ? '#F2F2F2' : '#3A3A3C' }]}>
                <AppText variant="caption" weight="800" color={good ? '#1C1C1E' : '#F2F2F2'}>
                  {getLineEvalLabel(line)}
                </AppText>
              </View>
              <AppText variant="footnote" numberOfLines={2} style={styles.moves}>
                {formatSanLine(fen, sans)}
              </AppText>
            </Tap>
          );
        })
      ) : (
        <AppText variant="footnote" tone="tertiary" style={styles.message}>
          {running ? 'Thinking…' : 'No moves: the game is over.'}
        </AppText>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  headerText: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  firstRow: {
    borderTopWidth: 0,
  },
  score: {
    minWidth: 54,
    height: 22,
    borderRadius: 5,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moves: {
    flex: 1,
  },
  message: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
});
