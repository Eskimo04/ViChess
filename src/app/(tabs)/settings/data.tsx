import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ListRow, ListSection } from '@/components/ui/List';
import { ScrollScreen } from '@/components/ui/Screen';
import { showToast } from '@/components/ui/Toast';
import { clearLichessAuth } from '@/lib/auth/lichessAuth';
import { confirmAsync } from '@/lib/dialogs';
import { listAccounts } from '@/lib/db/accounts';
import { clearEvalCache } from '@/lib/db/evals';
import { clearExplorerCache, resetPersonalExplorer } from '@/lib/db/explorer';
import { compactDatabase, deleteAllData, getStorageStats } from '@/lib/db/maintenance';
import { errorMessage, formatBytes, pluralize } from '@/lib/format';
import { invalidateGameData, queryKeys } from '@/lib/queryClient';
import { afterAccountTasks, indexPersonalExplorer } from '@/lib/sync/sync';
import { useSettings } from '@/state/settings';
import { cancelSync } from '@/state/sync';

type Task = 'rebuild' | 'evals' | 'explorer' | 'compact' | 'wipe';

export default function DataScreen() {
  const queryClient = useQueryClient();
  const stats = useQuery({ queryKey: queryKeys.storage, queryFn: getStorageStats });
  const [task, setTask] = useState<Task | null>(null);
  const [progress, setProgress] = useState(0);

  const run = async (name: Task, work: () => Promise<string>) => {
    if (task) return;
    setTask(name);
    try {
      const message = await work();
      showToast(message, 'success');
    } catch (error) {
      showToast(errorMessage(error), 'error');
    } finally {
      setTask(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.storage });
    }
  };

  const rebuild = () =>
    run('rebuild', async () => {
      setProgress(0);
      await resetPersonalExplorer();
      const processed = await indexPersonalExplorer({ onProgress: setProgress });
      invalidateGameData();
      return `Personal explorer rebuilt from ${pluralize(processed, 'game')}`;
    });

  const clearEvals = async () => {
    const confirmed = await confirmAsync(
      'Clear saved evaluations?',
      'Positions you analyzed will be computed again the next time you open them. Game reviews are kept.',
      { confirmLabel: 'Clear', destructive: true },
    );
    if (confirmed) {
      void run('evals', async () => {
        await clearEvalCache();
        return 'Saved evaluations cleared';
      });
    }
  };

  const clearExplorer = () =>
    run('explorer', async () => {
      await clearExplorerCache();
      return 'Explorer cache cleared';
    });

  const compact = () =>
    run('compact', async () => {
      await compactDatabase();
      return 'Storage compacted';
    });

  const resetSettings = async () => {
    const confirmed = await confirmAsync(
      'Reset all settings?',
      'Themes, board, engine and trainer settings go back to their defaults. Your games and repertoires are kept.',
      { confirmLabel: 'Reset', destructive: true },
    );
    if (!confirmed) return;
    const { activeAccountId, reset, set } = useSettings.getState();
    reset();
    set({ activeAccountId });
    showToast('Settings reset', 'success');
  };

  const wipe = async () => {
    const confirmed = await confirmAsync(
      'Delete all data?',
      'Every linked account, imported game, review, repertoire and drill history on this device is deleted. This cannot be undone.',
      { confirmLabel: 'Delete everything', destructive: true },
    );
    if (!confirmed) return;
    void run('wipe', async () => {
      const ids = (await listAccounts()).map((account) => account.id);
      ids.forEach(cancelSync);
      await Promise.all(ids.map((id) => afterAccountTasks(id, async () => undefined)));
      await deleteAllData();
      await clearLichessAuth();
      useSettings.getState().set({ activeAccountId: undefined });
      await queryClient.invalidateQueries();
      return 'All data deleted';
    });
  };

  const s = stats.data;
  const spinner = <ActivityIndicator size="small" />;

  return (
    <ScrollScreen refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()}>
      <ListSection title="On this device" footer={s?.bytes !== undefined ? `Database size: ${formatBytes(s.bytes)}` : undefined}>
        <ListRow title="Games" value={s ? s.games.toLocaleString() : '…'} />
        <ListRow title="Game reviews" value={s ? s.analyses.toLocaleString() : '…'} />
        <ListRow title="Repertoire moves" value={s ? s.repertoireMoves.toLocaleString() : '…'} />
        <ListRow title="Games in personal explorer" value={s ? s.personalIndexed.toLocaleString() : '…'} />
        <ListRow title="Saved evaluations" value={s ? s.cachedEvals.toLocaleString() : '…'} />
        <ListRow title="Cached explorer pages" value={s ? s.explorerCache.toLocaleString() : '…'} />
      </ListSection>

      <ListSection
        title="Maintenance"
        footer="Rebuilding re-reads every imported game; use it if the personal explorer looks wrong."
      >
        <ListRow
          icon={{ ios: 'arrow.triangle.2.circlepath', md: 'autorenew' }}
          title="Rebuild personal explorer"
          subtitle={task === 'rebuild' ? `Indexed ${pluralize(progress, 'game')}…` : undefined}
          right={task === 'rebuild' ? spinner : undefined}
          disabled={!!task}
          onPress={() => void rebuild()}
        />
        <ListRow
          icon={{ ios: 'bolt.horizontal.circle', md: 'bolt' }}
          iconColor="#F2994A"
          title="Clear saved evaluations"
          right={task === 'evals' ? spinner : undefined}
          disabled={!!task}
          onPress={() => void clearEvals()}
        />
        <ListRow
          icon={{ ios: 'books.vertical', md: 'menu_book' }}
          iconColor="#5B5FE0"
          title="Clear explorer cache"
          right={task === 'explorer' ? spinner : undefined}
          disabled={!!task}
          onPress={() => void clearExplorer()}
        />
        <ListRow
          icon={{ ios: 'arrow.down.right.and.arrow.up.left', md: 'compress' }}
          iconColor="#8E8E93"
          title="Compact storage"
          right={task === 'compact' ? spinner : undefined}
          disabled={!!task}
          onPress={() => void compact()}
        />
      </ListSection>

      <ListSection>
        <ListRow title="Reset settings" destructive disabled={!!task} onPress={() => void resetSettings()} />
        <ListRow
          title="Delete all data"
          destructive
          right={task === 'wipe' ? spinner : undefined}
          disabled={!!task}
          onPress={() => void wipe()}
        />
      </ListSection>
    </ScrollScreen>
  );
}
