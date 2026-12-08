import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform as RNPlatform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from '@/components/ui/Segmented';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { accountId, getAccount, PLATFORM_LABELS, type Platform } from '@/lib/db/accounts';
import { haptic } from '@/lib/feedback';
import { errorMessage } from '@/lib/format';
import { queryKeys } from '@/lib/queryClient';
import { isValidUsername, linkAccount, parseUsernameInput } from '@/lib/sync/sync';
import { useSettings } from '@/state/settings';
import { runSync } from '@/state/sync';
import { radius, spacing, useAppTheme } from '@/theme';

const PLATFORMS = [
  { value: 'chesscom' as const, label: PLATFORM_LABELS.chesscom },
  { value: 'lichess' as const, label: PLATFORM_LABELS.lichess },
];

export default function LinkAccountScreen() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const setSettings = useSettings((s) => s.set);
  const [platform, setPlatform] = useState<Platform>('chesscom');
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onChangeText = (text: string) => {
    setInput(text);
    setError(null);
    // A pasted profile link picks the platform.
    if (/lichess\.org/i.test(text)) setPlatform('lichess');
    else if (/chess\.com/i.test(text)) setPlatform('chesscom');
  };

  const submit = async () => {
    if (busy) return;
    const username = parseUsernameInput(input);
    if (!isValidUsername(username)) {
      haptic('error');
      setError('Enter a username, or paste a link to the profile.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const existing = await getAccount(accountId(platform, username));
      const account = await linkAccount(platform, input);
      setSettings({ activeAccountId: account.id });
      await queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
      showToast(existing ? `Switched to ${account.username}` : `${account.username} linked`, 'success');
      router.back();
      // The first import runs in the background; Home shows its progress.
      if (!existing) runSync(account.id).catch(() => undefined);
    } catch (caught) {
      haptic('error');
      setError(errorMessage(caught, 'Could not link this account.'));
    } finally {
      setBusy(false);
    }
  };

  const isSheet = RNPlatform.OS === 'ios';

  return (
    <ScrollView
      style={{ backgroundColor: isSheet ? 'transparent' : colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: isSheet ? spacing.xl : insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
      scrollEnabled={!isSheet}
    >
      <View style={styles.inner}>
        <View style={styles.header}>
          <AppText variant="title" style={styles.flex}>
            Link an account
          </AppText>
          <IconButton
            icon={{ ios: 'xmark', md: 'close' }}
            accessibilityLabel="Close"
            filled
            size={32}
            onPress={() => router.back()}
          />
        </View>
        <AppText variant="callout" tone="secondary">
          Your games are imported to this phone so you can review them offline, see your insights and explore your
          own openings.
        </AppText>

        <Segmented options={PLATFORMS} value={platform} onChange={setPlatform} />

        <View>
          <View
            style={[
              styles.inputRow,
              { backgroundColor: colors.surfaceAlt, borderColor: error ? colors.danger : 'transparent' },
            ]}
          >
            <Icon ios="person" md="person" size={18} color={colors.textSecondary} />
            <TextInput
              value={input}
              onChangeText={onChangeText}
              placeholder={`${PLATFORM_LABELS[platform]} username`}
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              spellCheck={false}
              autoFocus
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              editable={!busy}
              style={[styles.input, { color: colors.text }]}
              accessibilityLabel={`${PLATFORM_LABELS[platform]} username`}
              selectionColor={colors.accent}
            />
          </View>
          {error ? (
            <AppText variant="footnote" tone="danger" style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
        </View>

        <Button title="Link account" onPress={() => void submit()} loading={busy} disabled={!input.trim()} size="lg" block />

        <View style={styles.note}>
          <Icon ios="lock.fill" md="lock" size={13} color={colors.textTertiary} />
          <AppText variant="footnote" tone="tertiary" style={styles.flex}>
            Only public games are read. ViChess never asks for your password.
          </AppText>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  inner: {
    width: '100%',
    maxWidth: 520,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 17,
    height: '100%',
    outlineWidth: 0,
  },
  error: {
    marginTop: spacing.sm,
    marginLeft: spacing.xs,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    justifyContent: 'center',
  },
});
