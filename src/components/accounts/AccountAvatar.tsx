import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import { AppText } from '@/components/ui/Text';
import type { Account, Platform } from '@/lib/db/accounts';

/** Dot colors that tell the platforms apart (not brand logos). */
export const PLATFORM_COLORS: Record<Platform, string> = {
  chesscom: '#76A33D',
  lichess: '#8C8C8C',
};

interface Props {
  account: Pick<Account, 'username' | 'avatarUrl' | 'platform'>;
  size?: number;
  showPlatform?: boolean;
}

export function AccountAvatar({ account, size = 40, showPlatform = true }: Props) {
  return (
    <Avatar
      name={account.username}
      uri={account.avatarUrl}
      size={size}
      badgeColor={showPlatform ? PLATFORM_COLORS[account.platform] : undefined}
    />
  );
}

/** "GM", "IM", "FM" ... next to a name. */
export function TitleBadge({ title }: { title?: string }) {
  if (!title) return null;
  return (
    <View style={styles.title}>
      <AppText variant="caption" color="#FFFFFF" weight="800" style={styles.titleText}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    backgroundColor: '#B8323A',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  titleText: {
    fontSize: 10,
    letterSpacing: 0.3,
  },
});
