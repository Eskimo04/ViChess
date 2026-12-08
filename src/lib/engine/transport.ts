import ViChessStockfish from '../../../modules/vichess-stockfish';
import type { EngineTransport } from './types';

/** The embedded native Stockfish (iOS / Android), or null in Expo Go. */
export const createTransport = (): EngineTransport | null => {
  const native = ViChessStockfish;
  if (!native) return null;

  return {
    label: 'Stockfish 19',
    isNative: true,
    async start() {
      const info = await native.start();
      return {
        hardwareConcurrency: info.hardwareConcurrency,
        physicalMemoryMB: info.physicalMemoryMB,
      };
    },
    send(command) {
      native.send(command);
    },
    subscribe(listener) {
      const subscription = native.addListener('onOutput', (event) => {
        listener(event.data.split('\n'));
      });
      return () => subscription.remove();
    },
  };
};
