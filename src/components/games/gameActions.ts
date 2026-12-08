import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Share } from 'react-native';

import { showActionSheet } from '@/components/ui/ActionSheet';
import { showToast } from '@/components/ui/Toast';
import { confirmAsync } from '@/lib/dialogs';
import type { GameListItem } from '@/lib/db/games';
import { errorMessage } from '@/lib/format';
import { invalidateGameData } from '@/lib/queryClient';
import { removeGame } from '@/lib/sync/sync';

export function openGame(game: Pick<GameListItem, 'id'>) {
  router.push({ pathname: '/analysis', params: { gameId: game.id } });
}

const siteName = (url: string | undefined) =>
  !url ? undefined : url.includes('lichess.org') ? 'Lichess' : url.includes('chess.com') ? 'Chess.com' : 'the web';

/** Long-press actions of a game row. */
export function showGameActions(game: GameListItem) {
  const site = siteName(game.url);
  showActionSheet({
    title: `${game.white} vs ${game.black}`,
    message: game.opening,
    options: [
      {
        key: 'analyze',
        label: game.analyzed ? 'Open review' : 'Review game',
        icon: { ios: 'chart.xyaxis.line', md: 'monitoring' },
      },
      { key: 'copy', label: 'Copy PGN', icon: { ios: 'doc.on.doc', md: 'content_copy' } },
      { key: 'share', label: 'Share PGN', icon: { ios: 'square.and.arrow.up', md: 'share' } },
      {
        key: 'open',
        label: `Open on ${site ?? 'the web'}`,
        icon: { ios: 'safari', md: 'open_in_new' },
        disabled: !game.url,
      },
      { key: 'delete', label: 'Delete game', icon: { ios: 'trash', md: 'delete' }, destructive: true },
    ],
    onSelect: (key) => {
      void handleAction(key, game);
    },
  });
}

async function handleAction(key: string, game: GameListItem) {
  try {
    switch (key) {
      case 'analyze':
        openGame(game);
        break;
      case 'copy':
        await Clipboard.setStringAsync(game.pgn);
        showToast('PGN copied', 'success');
        break;
      case 'share':
        await Share.share({ message: game.pgn, title: `${game.white} vs ${game.black}` });
        break;
      case 'open':
        if (game.url) await WebBrowser.openBrowserAsync(game.url);
        break;
      case 'delete': {
        const confirmed = await confirmAsync(
          'Delete this game?',
          'The game and its review are removed from this device.',
          { confirmLabel: 'Delete', destructive: true },
        );
        if (!confirmed) return;
        await removeGame(game.id);
        invalidateGameData();
        showToast('Game deleted');
        break;
      }
    }
  } catch (error) {
    showToast(errorMessage(error), 'error');
  }
}
