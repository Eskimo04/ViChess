import { useQuery } from '@tanstack/react-query';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { AccountAvatar } from '@/components/accounts/AccountAvatar';
import { ListRow, ListSection, SwitchRow } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Stepper } from '@/components/ui/Stepper';
import { useActiveAccount } from '@/hooks/useAccounts';
import { PLATFORM_LABELS } from '@/lib/db/accounts';
import { countGamesByAccount } from '@/lib/db/games';
import { pluralize } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { useSettings, type AppearanceMode } from '@/state/settings';
import { getBoardTheme } from '@/theme/boards';
import { pieceSetName } from '@/theme/pieces';

const APPEARANCE_LABELS: Record<AppearanceMode, string> = {
  system: 'Automatic',
  light: 'Light',
  dark: 'Dark',
};

/** iOS-style colored tiles for the setting groups. */
const TILE = {
  accounts: '#34A0F5',
  theme: '#A35BDB',
  board: '#B0815A',
  engine: '#30B45F',
  sound: '#F2994A',
  haptics: '#EB4C6A',
  trainer: '#5B5FE0',
  check: '#13A89E',
  data: '#8E8E93',
  about: '#3B82F6',
};

export default function SettingsScreen() {
  const { accounts, account: active } = useActiveAccount();
  const counts = useQuery({ queryKey: [...queryKeys.games, 'by-account'], queryFn: countGamesByAccount });
  const settings = useSettings();
  const set = settings.set;
  const version = Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ScrollScreen>
      <ListSection
        title="Accounts"
        footer={
          accounts.length > 1
            ? 'Switch the active account from the Home screen. Games stay on this device.'
            : 'Games are imported to this device, so reviews and insights work offline.'
        }
      >
        {accounts.map((item) => (
          <ListRow
            key={item.id}
            left={<AccountAvatar account={item} size={32} />}
            title={item.username}
            subtitle={`${PLATFORM_LABELS[item.platform]} · ${pluralize(counts.data?.[item.id] ?? 0, 'game')}`}
            value={item.id === active?.id ? 'Active' : undefined}
            onPress={() => router.push({ pathname: '/settings/account/[id]', params: { id: item.id } })}
          />
        ))}
        <ListRow
          icon={{ ios: 'plus', md: 'add' }}
          iconColor={TILE.accounts}
          title="Link an account"
          onPress={() => router.push('/link-account')}
        />
      </ListSection>

      <ListSection title="Appearance">
        <ListRow
          icon={{ ios: 'paintpalette.fill', md: 'palette' }}
          iconColor={TILE.theme}
          title="Theme & colors"
          value={APPEARANCE_LABELS[settings.appearance]}
          onPress={() => router.push('/settings/appearance')}
        />
        <ListRow
          icon={{ ios: 'checkerboard.rectangle', md: 'grid_view' }}
          iconColor={TILE.board}
          title="Board & pieces"
          value={`${getBoardTheme(settings.boardTheme).name} · ${pieceSetName(settings.pieceSet)}`}
          onPress={() => router.push('/settings/board')}
        />
      </ListSection>

      <ListSection title="Analysis">
        <ListRow
          icon={{ ios: 'cpu', md: 'memory' }}
          iconColor={TILE.engine}
          title="Engine & analysis"
          value={`Depth ${settings.depth}`}
          onPress={() => router.push('/settings/engine')}
        />
      </ListSection>

      <ListSection title="Sound & feel">
        <SwitchRow
          icon={{ ios: 'speaker.wave.2.fill', md: 'volume_up' }}
          iconColor={TILE.sound}
          title="Move sounds"
          value={settings.sounds}
          onValueChange={(sounds) => set({ sounds })}
        />
        {Platform.OS !== 'web' ? (
          <SwitchRow
            icon={{ ios: 'iphone.radiowaves.left.and.right', md: 'vibration' }}
            iconColor={TILE.haptics}
            title="Haptics"
            value={settings.haptics}
            onValueChange={(haptics) => set({ haptics })}
          />
        ) : null}
      </ListSection>

      <ListSection
        title="Opening trainer"
        footer="New positions are added to your drills each day; positions due for review always appear. Engine checks flag repertoire moves that lose more winning chances than the limit."
      >
        <ListRow
          icon={{ ios: 'rectangle.stack.fill', md: 'style' }}
          iconColor={TILE.trainer}
          title="New per day"
          right={
            <Stepper
              value={settings.newCardsPerDay}
              min={0}
              max={50}
              onChange={(newCardsPerDay) => set({ newCardsPerDay })}
              accessibilityLabel="New positions per day"
            />
          }
        />
        <ListRow
          icon={{ ios: 'exclamationmark.magnifyingglass', md: 'troubleshoot' }}
          iconColor={TILE.check}
          title="Engine check limit"
          right={
            <Stepper
              value={settings.engineCheckThreshold}
              min={3}
              max={25}
              format={(value) => `${value}%`}
              onChange={(engineCheckThreshold) => set({ engineCheckThreshold })}
              accessibilityLabel="Engine check limit"
            />
          }
        />
      </ListSection>

      <ListSection>
        <ListRow
          icon={{ ios: 'internaldrive.fill', md: 'storage' }}
          iconColor={TILE.data}
          title="Storage & data"
          onPress={() => router.push('/settings/data')}
        />
        <ListRow
          icon={{ ios: 'info.circle.fill', md: 'info' }}
          iconColor={TILE.about}
          title="About ViChess"
          value={version}
          onPress={() => router.push('/settings/about')}
        />
      </ListSection>
    </ScrollScreen>
  );
}
