import { queryOptions } from '@tanstack/react-query';

import { getRepertoire, getRepMoves } from '@/lib/db/repertoires';
import { queryKeys } from '@/lib/queryClient';

/** A repertoire with its moves (null when it no longer exists). */
export const repertoireQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.repertoire(id),
    queryFn: async () => {
      const [repertoire, moves] = await Promise.all([getRepertoire(id), getRepMoves(id)]);
      return repertoire ? { repertoire, moves } : null;
    },
    enabled: !!id,
  });
