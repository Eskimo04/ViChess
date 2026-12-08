import { useSyncExternalStore } from 'react';

import { engine } from '@/lib/engine/engine';
import type { EngineState } from '@/lib/engine/types';

/** Live state of the app-wide engine (status, threads, hash...). */
export function useEngineState(): EngineState {
  return useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
}
