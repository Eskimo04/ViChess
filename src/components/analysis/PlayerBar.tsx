import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { formatClock, getCapturedPieces, getMaterialDifference } from '@/lib/chess';
import { radius, spacing, useAppTheme } from '@/theme';
import { getPieceImage, type PieceCode } from '@/theme/pieces';
import type { Clock } from '@/types/chess';

export const PLAYER_BAR_HEIGHT = 40;

interface Props {
  name: string;
  color: 'w' | 'b';
  fen: string;
  rating?: number;
  title?: string;
  clock?: Clock;
  /** Highlights the clock (this side is to move). */
  active?: boolean;
  /** Small text after the name, e.g. "thinking…". */
  status?: string;
}

/** Name, rating, captured pieces, material balance and clock of one side. */
export const PlayerBar = memo(function PlayerBar({ name, color, fen, rating, title, clock, active, status }: Props) {
  const { colors, dark, pieceSet } = useAppTheme();
  const captured = getCapturedPieces(fen, color).filter((entry) => entry.count > 0);
  const balance = getMaterialDifference(fen) * (color === 'w' ? 1 : -1);

  return (
    <View
      style={styles.bar}
      accessible
      accessibilityLabel={`${color === 'w' ? 'White' : 'Black'}: ${title ? `${title} ` : ''}${name}${
        rating ? `, rated ${rating}` : ''
      }${balance > 0 ? `, up ${balance} in material` : ''}${clock ? `, clock ${formatClock(clock)}` : ''}`}
    >
      <View
        style={[
          styles.avatar,
          { backgroundColor: color === 'w' ? '#ECECEC' : '#2C2C2E', borderColor: colors.separator },
        ]}
      >
        <Image
          source={getPieceImage(pieceSet, `${color}K` as PieceCode)}
          style={styles.avatarPiece}
          contentFit="contain"
        />
      </View>
      <View style={styles.info}>
        <View style={styles.nameRow}>
          {title ? (
            <View style={[styles.title, { backgroundColor: colors.danger }]}>
              <AppText variant="caption" color="#FFFFFF" weight="800">
                {title}
              </AppText>
            </View>
          ) : null}
          <AppText variant="subhead" weight="700" numberOfLines={1} style={styles.name}>
            {name}
          </AppText>
          {rating ? (
            <AppText variant="footnote" tone="secondary">
              ({rating})
            </AppText>
          ) : null}
          {status ? (
            <AppText variant="footnote" tone="secondary" numberOfLines={1}>
              {status}
            </AppText>
          ) : null}
        </View>
        <View style={styles.material}>
          {captured.map((entry) => (
            <View key={entry.piece} style={styles.group}>
              {Array.from({ length: entry.count }, (_, index) => (
                <Image
                  key={index}
                  source={getPieceImage(pieceSet, entry.piece as PieceCode)}
                  style={[styles.captured, index > 0 ? styles.stacked : null]}
                  contentFit="contain"
                />
              ))}
            </View>
          ))}
          {balance > 0 ? (
            <AppText variant="caption" tone="secondary" style={styles.balance}>
              +{balance}
            </AppText>
          ) : null}
        </View>
      </View>
      {clock ? (
        <View
          style={[
            styles.clock,
            active
              ? { backgroundColor: dark ? '#F2F2F2' : '#1C1C1E' }
              : { backgroundColor: colors.surfaceAlt },
          ]}
        >
          <AppText
            variant="mono"
            color={active ? (dark ? '#1C1C1E' : '#FFFFFF') : colors.textSecondary}
            style={styles.clockText}
          >
            {formatClock(clock)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: {
    height: PLAYER_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPiece: {
    width: 24,
    height: 24,
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    flexShrink: 1,
  },
  title: {
    paddingHorizontal: 4,
    borderRadius: 4,
  },
  material: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 15,
    gap: 3,
  },
  group: {
    flexDirection: 'row',
  },
  captured: {
    width: 15,
    height: 15,
  },
  stacked: {
    marginLeft: -9,
  },
  balance: {
    marginLeft: 2,
  },
  clock: {
    minWidth: 68,
    height: 30,
    borderRadius: 6,
    paddingHorizontal: spacing.sm,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  clockText: {
    fontSize: 15,
  },
});
