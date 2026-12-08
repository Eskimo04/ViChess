import { useQuery } from '@tanstack/react-query';

import { listAccounts, type Account } from '@/lib/db/accounts';
import { queryKeys } from '@/lib/queryClient';
import { useSettings } from '@/state/settings';

export function useAccounts() {
  return useQuery({ queryKey: queryKeys.accounts, queryFn: listAccounts });
}

/** The selected account, or the first one when none is selected. */
export function useActiveAccount(): { account: Account | undefined; accounts: Account[]; loading: boolean } {
  const { data: accounts = [], isPending } = useAccounts();
  const activeId = useSettings((s) => s.activeAccountId);
  const account = accounts.find((item) => item.id === activeId) ?? accounts[0];
  return { account, accounts, loading: isPending };
}
