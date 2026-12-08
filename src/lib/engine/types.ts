export interface EngineDeviceInfo {
  hardwareConcurrency: number;
  physicalMemoryMB: number;
}

/** Low-level connection to a UCI engine (native module or web worker). */
export interface EngineTransport {
  /** Human readable engine name, e.g. "Stockfish 19". */
  readonly label: string;
  /** True for the embedded native engine (full strength, multi-threaded). */
  readonly isNative: boolean;
  start(): Promise<EngineDeviceInfo>;
  send(command: string): void;
  /** Receives engine output, one or more lines at a time. */
  subscribe(listener: (lines: string[]) => void): () => void;
}

export type EngineStatus = 'idle' | 'starting' | 'ready' | 'error' | 'unavailable';

export interface EngineState {
  status: EngineStatus;
  label: string;
  isNative: boolean;
  error?: string;
  device?: EngineDeviceInfo;
  /** Engine's own name from `id name`. */
  idName?: string;
  /** Threads value the engine runs with. */
  threads: number;
  /** Hash size in MB. */
  hash: number;
  /** Max Threads the engine accepts. */
  maxThreads: number;
}
