import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { TitleBadge } from '@/components/accounts/AccountAvatar';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Tap } from '@/components/ui/Tap';
import { AppText } from '@/components/ui/Text';
import type { GameListItem } from '@/lib/db/games';
import {
  formatAccuracy,
  formatTimeControl,
  gameDateLabel,
  gamePerspective,
  RESULT_LABELS,
  SPEED_LABELS,
} from '@/lib/format';
import { radius, spacing, useAppTheme } from '@/theme';

interface Props {
  game: GameListItem;
  onPress: (game: GameListItem) => void;
  onLongPress?: (game: GameListItem) => void;
}

const RESULT_ICONS: Record<'win' | 'loss' | 'draw', IconName> = {
  win: { ios: 'plus', md: 'add' },
  loss: { ios: 'minus', md: 'remove' },
  draw: { ios: 'equal', md: 'drag_handle' },
};

/** One game in a list: result, opponent, opening, time control and accuracy. */
export const GameRow = memo(function GameRow({ game, onPress, onLongPress }: Props) {
  const { colors } = useAppTheme();
  const view = gamePerspective(game);
  const result = game.userResult;
  const resultColor =
    result === 'win' ? colors.success : result === 'loss' ? colors.danger : colors.textSecondary;

  const title = view.userColor ? view.opponent : `${game.white} – ${game.black}`;
  const elo = view.userColor ? view.opponentElo : undefined;
  const timeControl = formatTimeControl(game.timeControl);
  const meta = [
    game.speed === 'unknown' && !timeControl ? undefined : `${SPEED_LABELS[game.speed]}${timeControl ? ` ${timeControl}` : ''}`,
    gameDateLabel(game),
  ]
    .filter(Boolean)
    .join(' · ');
  const accuracy = view.userColor ? formatAccuracy(view.userAccuracy) : undefined;
  // The swatch sits beside the opponent's name, so it shows their color.
  const opponentColor = view.userColor ? (view.userColor === 'w' ? 'b' : 'w') : undefined;
  const intro = view.userColor
    ? `${result ? RESULT_LABELS[result] : 'Played'} as ${view.userColor === 'w' ? 'White' : 'Black'} against ${title}`
    : title;
  const label = [`${intro}${elo ? `, rated ${elo}` : ''}`, game.opening, meta, accuracy && `Accuracy ${accuracy}`]
    .filter(Boolean)
    .join('. ');

  return (
    <Tap
      onPress={() => onPress(game)}
      onLongPress={onLongPress ? () => onLongPress(game) : undefined}
      delayLongPress={350}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.result, { backgroundColor: result ? `${resultColor}24` : colors.surfaceAlt }]}>
        {result ? (
          <Icon {...RESULT_ICONS[result]} size={16} color={resultColor} weight="bold" />
        ) : (
          <Icon ios="doc.text" md="description" size={16} color={colors.textSecondary} />
        )}
      </View>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          {opponentColor ? (
            <View
              style={[
                styles.colorSwatch,
                {
                  backgroundColor: opponentColor === 'w' ? '#F2F2F2' : '#2A2A2E',
                  borderColor: colors.border,
                },
              ]}
            />
          ) : null}
          <TitleBadge title={view.userColor ? view.opponentTitle : undefined} />
          <AppText variant="headline" numberOfLines={1} style={styles.shrink}>
            {title}
          </AppText>
          {elo ? (
            <AppText variant="subhead" tone="secondary" style={styles.tabular}>
              {elo}
            </AppText>
          ) : null}
        </View>
        <AppText variant="footnote" tone="secondary" numberOfLines={1}>
          {game.opening ?? meta}
        </AppText>
        {game.opening ? (
          <AppText variant="caption" tone="tertiary" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {accuracy ? (
        <View style={[styles.accuracy, { backgroundColor: colors.surfaceAlt }]}>
          <AppText variant="subhead" weight="700" style={styles.tabular}>
            {accuracy}
          </AppText>
        </View>
      ) : game.analyzed ? (
        <Icon ios="chart.xyaxis.line" md="monitoring" size={16} color={colors.textTertiary} />
      ) : null}
    </Tap>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 64,
  },
  result: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colorSwatch: {
    width: 11,
    height: 11,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  shrink: {
    flexShrink: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  accuracy: {
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
