import * as Clipboard from 'expo-clipboard';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform as RNPlatform, StyleSheet, TextInput, View } from 'react-native';

import { GameRow } from '@/components/games/GameRow';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { Segmented } from '@/components/ui/Segmented';
import { AppText } from '@/components/ui/Text';
import { showToast } from '@/components/ui/Toast';
import { fetchChessComArchives, fetchChessComMonth } from '@/lib/api/chesscom';
import { fetchLichessGamePgn, fetchLichessGames } from '@/lib/api/lichess';
import { PLATFORM_LABELS, type Platform } from '@/lib/db/accounts';
import { saveGame, type GameListItem, type GameRecord } from '@/lib/db/games';
import { haptic } from '@/lib/feedback';
import { errorMessage, pluralize } from '@/lib/format';
import { detectInput } from '@/lib/importInput';
import { invalidateGameData } from '@/lib/queryClient';
import { importChessComGame, importLichessGame, importPgnGame, type ImportedGame } from '@/lib/sync/importers';
import { isValidUsername, parseUsernameInput } from '@/lib/sync/sync';
import { radius, spacing, useAppTheme } from '@/theme';

type Mode = 'paste' | 'player';
const MODES = [
  { value: 'paste' as const, label: 'Paste' },
  { value: 'player' as const, label: 'From a player' },
];
const PLATFORMS = [
  { value: 'chesscom' as const, label: PLATFORM_LABELS.chesscom },
  { value: 'lichess' as const, label: PLATFORM_LABELS.lichess },
];
const RECENT_GAMES = 30;

const toListItem = (record: GameRecord): GameListItem => ({ ...record, analyzed: false });

export default function ImportScreen() {
  const [mode, setMode] = useState<Mode>('paste');
  return (
    <ScrollScreen>
      <Stack.Screen
        options={{
          title: 'Analyze a game',
          headerLeft:
            RNPlatform.OS === 'ios'
              ? () => <Button title="Cancel" variant="plain" size="sm" onPress={() => router.back()} />
              : undefined,
        }}
      />
      <Segmented options={MODES} value={mode} onChange={setMode} />
      {mode === 'paste' ? <PasteImport /> : <PlayerImport />}
    </ScrollScreen>
  );
}

/** Opens a saved game's review in place of this screen. */
const openReview = (id: string) => router.replace({ pathname: '/analysis', params: { gameId: id } });

function PasteImport() {
  const { colors } = useAppTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const detected = useMemo(() => detectInput(text), [text]);

  const paste = async () => {
    try {
      const value = await Clipboard.getStringAsync();
      if (!value.trim()) {
        showToast('The clipboard is empty');
        return;
      }
      setText(value);
      setError(null);
    } catch {
      showToast('Could not read the clipboard', 'error');
    }
  };

  const submit = async () => {
    if (busy) return;
    setError(null);
    try {
      switch (detected.kind) {
        case 'fen':
          router.replace({ pathname: '/analysis', params: { fen: detected.fen } });
          return;
        case 'lichess': {
          setBusy(true);
          const pgn = await fetchLichessGamePgn(detected.id);
          const imported = importPgnGame(pgn, { id: `lichess:${detected.id}`, source: 'lichess' });
          if (!imported) throw new Error('Lichess sent a game this app cannot read.');
          imported.record.url = `https://lichess.org/${detected.id}`;
          imported.record.site = 'Lichess';
          const id = await saveGame(imported.record);
          invalidateGameData();
          openReview(id);
          return;
        }
        case 'pgn': {
          setBusy(true);
          const games = detected.games.map((pgn) => importPgnGame(pgn)).filter((game): game is ImportedGame => !!game);
          if (!games.length) throw new Error('This PGN has no game that can be read. Check its moves.');
          const ids: string[] = [];
          for (const game of games) ids.push(await saveGame(game.record));
          invalidateGameData();
          if (games.length > 1) showToast(`${pluralize(games.length, 'game')} added to your games`, 'success');
          openReview(ids[0]);
          return;
        }
        case 'chesscom-link':
          setError(
            'Chess.com game links cannot be opened directly. Use "From a player" to load the game, or copy its PGN from the Share menu on Chess.com.',
          );
          return;
        default:
          setError(
            detected.kind === 'unknown'
              ? "This doesn't look like a PGN, a FEN or a Lichess game link. Check the moves and try again."
              : 'Paste a PGN, a FEN or a Lichess game link.',
          );
      }
    } catch (caught) {
      haptic('error');
      setError(errorMessage(caught, 'Could not open this game.'));
    } finally {
      setBusy(false);
    }
  };

  const hint =
    detected.kind === 'pgn'
      ? `${
          detected.games.length > 1
            ? `PGN with ${detected.games.length} games: all are saved, the first one opens.`
            : 'PGN game'
        }${detected.invalid ? ` ${pluralize(detected.invalid, 'game')} can't be read and will be skipped.` : ''}`
      : detected.kind === 'fen'
        ? 'Position (FEN): opens on the analysis board'
        : detected.kind === 'lichess'
          ? `Lichess game ${detected.id}`
          : detected.kind === 'chesscom-link'
            ? 'Chess.com link'
            : undefined;

  return (
    <View style={styles.section}>
      <View style={[styles.editor, { backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border }]}>
        <TextInput
          value={text}
          onChangeText={(value) => {
            setText(value);
            setError(null);
          }}
          placeholder={'Paste a PGN, a FEN or a Lichess game link\n\n1. e4 e5 2. Nf3 Nc6 …'}
          placeholderTextColor={colors.textTertiary}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textAlignVertical="top"
          style={[styles.textArea, { color: colors.text }]}
          accessibilityLabel="Game to analyze"
        />
      </View>
      {hint ? (
        <View style={styles.hint}>
          <Icon ios="checkmark.circle.fill" md="check_circle" size={15} color={colors.success} />
          <AppText variant="footnote" tone="secondary" style={styles.flex}>
            {hint}
          </AppText>
        </View>
      ) : null}
      {error ? (
        <AppText variant="footnote" tone="danger">
          {error}
        </AppText>
      ) : null}
      <View style={styles.buttons}>
        <Button
          title="Paste"
          icon={{ ios: 'doc.on.clipboard', md: 'content_paste' }}
          variant="gray"
          onPress={() => void paste()}
          style={styles.flex}
        />
        {text ? (
          <Button title="Clear" variant="gray" onPress={() => setText('')} style={styles.flex} />
        ) : null}
      </View>
      <Button
        title={detected.kind === 'fen' ? 'Open position' : 'Review game'}
        icon={{ ios: 'chart.xyaxis.line', md: 'monitoring' }}
        onPress={() => void submit()}
        loading={busy}
        disabled={detected.kind === 'empty'}
        size="lg"
        block
      />
      <Button
        title="Open an empty analysis board"
        variant="plain"
        onPress={() => router.replace('/analysis')}
      />
    </View>
  );
}

async function fetchRecentGames(platform: Platform, username: string): Promise<ImportedGame[]> {
  if (platform === 'lichess') {
    const games = await fetchLichessGames(username, { max: RECENT_GAMES });
    return games
      .map((game) => importLichessGame(game, { accountId: null, username }))
      .filter((game): game is ImportedGame => !!game);
  }
  const archives = await fetchChessComArchives(username);
  const imported: ImportedGame[] = [];
  // Newest months first, until there are enough games.
  for (const url of [...archives].reverse().slice(0, 3)) {
    const month = await fetchChessComMonth(url);
    for (const game of month) {
      const result = importChessComGame(game, { accountId: null, username });
      if (result) imported.push(result);
    }
    if (imported.length >= RECENT_GAMES) break;
  }
  return imported.sort((a, b) => (b.record.playedAt ?? 0) - (a.record.playedAt ?? 0)).slice(0, RECENT_GAMES);
}

function PlayerImport() {
  const { colors } = useAppTheme();
  const [platform, setPlatform] = useState<Platform>('chesscom');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<{ username: string; games: ImportedGame[] } | null>(null);

  const search = async () => {
    const username = parseUsernameInput(input);
    if (!isValidUsername(username)) {
      haptic('error');
      setError('Enter a username, or paste a link to the profile.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const games = await fetchRecentGames(platform, username);
      setResults({ username, games });
      if (!games.length) setError(`No finished standard games found for ${username}.`);
    } catch (caught) {
      haptic('error');
      setResults(null);
      setError(errorMessage(caught, 'Could not load the games.'));
    } finally {
      setBusy(false);
    }
  };

  const open = async (item: GameListItem) => {
    const game = results?.games.find((entry) => entry.record.id === item.id);
    if (!game || opening) return;
    setOpening(item.id);
    try {
      const id = await saveGame(game.record);
      invalidateGameData();
      openReview(id);
    } catch (caught) {
      showToast(errorMessage(caught), 'error');
      setOpening(null);
    }
  };

  return (
    <View style={styles.section}>
      <AppText variant="callout" tone="secondary">
        Load the recent games of any player. The game you pick is saved under Other games.
      </AppText>
      <Segmented options={PLATFORMS} value={platform} onChange={(value) => { setPlatform(value); setResults(null); }} />
      <View style={[styles.inputRow, { backgroundColor: colors.surfaceAlt, borderColor: error ? colors.danger : 'transparent' }]}>
        <Icon ios="person" md="person" size={18} color={colors.textSecondary} />
        <TextInput
          value={input}
          onChangeText={(value) => {
            setInput(value);
            setError(null);
            if (/lichess\.org/i.test(value)) setPlatform('lichess');
            else if (/chess\.com/i.test(value)) setPlatform('chesscom');
          }}
          placeholder={`${PLATFORM_LABELS[platform]} username`}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          spellCheck={false}
          returnKeyType="search"
          onSubmitEditing={() => void search()}
          style={[styles.input, { color: colors.text }]}
          accessibilityLabel={`${PLATFORM_LABELS[platform]} username`}
        />
      </View>
      {error ? (
        <AppText variant="footnote" tone="danger">
          {error}
        </AppText>
      ) : null}
      <Button title="Load games" onPress={() => void search()} loading={busy} disabled={!input.trim()} block />
      {results?.games.length ? (
        <ListSection title={`Recent games of ${results.username}`}>
          {results.games.map((game) =>
            opening === game.record.id ? (
              <View key={game.record.id} style={styles.opening}>
                <ActivityIndicator />
              </View>
            ) : (
              <GameRow key={game.record.id} game={toListItem(game.record)} onPress={(item) => void open(item)} />
            ),
          )}
        </ListSection>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  flex: {
    flex: 1,
  },
  editor: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 180,
  },
  textArea: {
    minHeight: 180,
    padding: spacing.md,
    fontSize: 15,
    fontFamily: RNPlatform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: '100%',
  },
  opening: {
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
