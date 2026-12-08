import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { getAllRepMoves } from '@/lib/db/repertoires';
import { queryKeys } from '@/lib/queryClient';
import { buildRepIndex, type RepIndex } from '@/lib/trainer/repertoire';

const EMPTY: RepIndex = new Map();

/** Moves of every repertoire, by position (for marks in the explorer). */
export function useAllRepertoiresIndex(): RepIndex {
  const { data } = useQuery({ queryKey: [...queryKeys.repertoires, 'all-moves'], queryFn: getAllRepMoves });
  return useMemo(() => (data ? buildRepIndex(data) : EMPTY), [data]);
}
