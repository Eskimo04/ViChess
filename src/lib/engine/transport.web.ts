import type { EngineTransport } from './types';

const ENGINE_PATH = '/engines/stockfish-18/stockfish-18-lite-single.js';

const isWasmSupported = () =>
  typeof WebAssembly === 'object' &&
  WebAssembly.validate(Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00));

/** Web fallback: Stockfish 18 Lite compiled to WebAssembly, in a worker. */
export const createTransport = (): EngineTransport | null => {
  if (typeof Worker === 'undefined' || !isWasmSupported()) return null;

  let worker: Worker | null = null;
  const listeners = new Set<(lines: string[]) => void>();

  return {
    label: 'Stockfish 18 Lite (web)',
    isNative: false,
    async start() {
      if (!worker) {
        worker = new Worker(ENGINE_PATH);
        worker.onmessage = (event: MessageEvent) => {
          const lines = String(event.data).split('\n');
          listeners.forEach((listener) => listener(lines));
        };
      }
      const nav = navigator as Navigator & { deviceMemory?: number };
      return {
        hardwareConcurrency: nav.hardwareConcurrency ?? 1,
        physicalMemoryMB: Math.round((nav.deviceMemory ?? 4) * 1024),
      };
    },
    send(command) {
      worker?.postMessage(command);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};
