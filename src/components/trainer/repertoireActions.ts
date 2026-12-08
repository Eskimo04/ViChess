import { router } from 'expo-router';

import { showActionSheet } from '@/components/ui/ActionSheet';
import { promptText } from '@/components/ui/TextPrompt';
import { showToast } from '@/components/ui/Toast';
import { confirmAsync } from '@/lib/dialogs';
import { deleteRepertoire, renameRepertoire } from '@/lib/db/repertoires';
import { errorMessage } from '@/lib/format';
import { queryClient, queryKeys } from '@/lib/queryClient';

/** Refreshes everything that depends on repertoires and drill cards. */
export function refreshTrainer(repertoireId?: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.repertoires });
  void queryClient.invalidateQueries({ queryKey: queryKeys.drillStats });
  void queryClient.invalidateQueries({ queryKey: queryKeys.insights });
  if (repertoireId) void queryClient.invalidateQueries({ queryKey: queryKeys.repertoire(repertoireId) });
}

export type RepertoireActionKey = 'drill' | 'check' | 'rename' | 'delete';

interface RepRef {
  id: string;
  name: string;
  moves: number;
  cards: number;
}

export async function runRepertoireAction(
  key: string,
  rep: Pick<RepRef, 'id' | 'name'>,
  options: { onDeleted?: () => void } = {},
) {
  try {
    switch (key) {
      case 'drill':
        router.push({ pathname: '/drill', params: { repId: rep.id } });
        break;
      case 'check':
        router.push({ pathname: '/engine-check/[id]', params: { id: rep.id } });
        break;
      case 'rename': {
        const name = await promptText({ title: 'Rename repertoire', initialValue: rep.name, maxLength: 60 });
        if (!name) return;
        await renameRepertoire(rep.id, name);
        refreshTrainer(rep.id);
        break;
      }
      case 'delete': {
        const ok = await confirmAsync(
          `Delete "${rep.name}"?`,
          'Its moves and drill progress are removed from this device.',
          { confirmLabel: 'Delete', destructive: true },
        );
        if (!ok) return;
        await deleteRepertoire(rep.id);
        refreshTrainer(rep.id);
        showToast('Repertoire deleted');
        options.onDeleted?.();
        break;
      }
    }
  } catch (error) {
    showToast(errorMessage(error), 'error');
  }
}

/** Long-press actions of a repertoire. */
export function showRepertoireActions(rep: RepRef) {
  showActionSheet({
    title: rep.name,
    options: [
      { key: 'drill', label: 'Drill this repertoire', icon: { ios: 'play.fill', md: 'play_arrow' }, disabled: !rep.cards },
      { key: 'check', label: 'Engine check', icon: { ios: 'cpu', md: 'memory' }, disabled: !rep.moves },
      { key: 'rename', label: 'Rename', icon: { ios: 'pencil', md: 'edit' } },
      { key: 'delete', label: 'Delete repertoire', icon: { ios: 'trash', md: 'delete' }, destructive: true },
    ],
    onSelect: (key) => void runRepertoireAction(key, rep),
  });
}
