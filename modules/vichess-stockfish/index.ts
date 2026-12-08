import { NativeModule, requireOptionalNativeModule } from 'expo';

export type StockfishStartInfo = {
  /** Absolute path of the NNUE network the engine loaded. */
  networkPath: string;
  /** Logical CPU cores reported by the OS. */
  hardwareConcurrency: number;
  /** Total device memory in MB. */
  physicalMemoryMB: number;
};

export type StockfishOutputEvent = {
  /** One or more UCI output lines separated by "\n". */
  data: string;
};

type ViChessStockfishEvents = {
  onOutput: (event: StockfishOutputEvent) => void;
};

declare class ViChessStockfishNativeModule extends NativeModule<ViChessStockfishEvents> {
  /** Starts the embedded engine (no-op if it already runs) and returns device info. */
  start(): Promise<StockfishStartInfo>;
  /** Sends one UCI command, e.g. `position startpos moves e2e4` or `go depth 18`. */
  send(command: string): void;
  isRunning(): boolean;
}

/**
 * The embedded Stockfish engine, or `null` where the native module is not
 * linked (web, Expo Go). See README for building the native app.
 */
const ViChessStockfish =
  requireOptionalNativeModule<ViChessStockfishNativeModule>('ViChessStockfish');

export default ViChessStockfish;
