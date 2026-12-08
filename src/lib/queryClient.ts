import { QueryClient } from '@tanstack/react-query';

/** Shared React Query client. Most queries read the local database. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
      // Local database reads must run offline too.
      networkMode: 'always',
    },
    mutations: {
      networkMode: 'always',
    },
  },
});

/** Query keys used across the app. */
export const queryKeys = {
  accounts: ['accounts'] as const,
  games: ['games'] as const,
  game: (id: string) => ['game', id] as const,
  analysis: (id: string) => ['analysis', id] as const,
  repertoires: ['repertoires'] as const,
  repertoire: (id: string) => ['repertoire', id] as const,
  drillStats: ['drill-stats'] as const,
  insights: ['insights'] as const,
  explorer: ['explorer'] as const,
  storage: ['storage'] as const,
  lichessAuth: ['lichess-auth'] as const,
};

/** Refreshes everything that depends on the games table. */
export function invalidateGameData() {
  void queryClient.invalidateQueries({ queryKey: queryKeys.games });
  void queryClient.invalidateQueries({ queryKey: queryKeys.accounts });
  void queryClient.invalidateQueries({ queryKey: queryKeys.insights });
  void queryClient.invalidateQueries({ queryKey: queryKeys.explorer });
  void queryClient.invalidateQueries({ queryKey: queryKeys.storage });
}
