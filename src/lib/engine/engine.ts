import { createTransport } from './transport';
import type { EngineDeviceInfo, EngineState, EngineTransport } from './types';

type OptionValue = string | number | boolean;

export interface SearchRequest {
  fen: string;
  /** Moves (UCI) to play from `fen` before searching. */
  moves?: string[];
  /** Arguments of `go`, e.g. "depth 18" or "depth 16 movetime 3000". */
  go: string;
  /** UCI options to set before this search (only changed values are sent). */
  options?: Record<string, OptionValue>;
  /** Send `ucinewgame` first (clears the hash). */
  newGame?: boolean;
  /** Latest `info` line of each PV while the search runs (throttled). */
  onUpdate?: (lines: string[]) => void;
}

export interface SearchHandle {
  /** Engine output up to `bestmove`, or null if the search was cancelled. */
  promise: Promise<string[] | null>;
  cancel(): void;
}

interface Job extends SearchRequest {
  id: number;
  lines: string[];
  latestByPv: Map<string, string>;
  lastUpdate: number;
  started: boolean;
  cancelled: boolean;
  resolve(lines: string[] | null): void;
}

interface Waiter {
  match(line: string): boolean;
  resolve(): void;
  reject(error: Error): void;
  timer: ReturnType<typeof setTimeout>;
}

const UPDATE_INTERVAL_MS = 80;
const HANDSHAKE_TIMEOUT_MS = 30_000;

const defaultThreads = (device: EngineDeviceInfo, isNative: boolean): number => {
  if (!isNative) return 1;
  const cores = Math.max(1, device.hardwareConcurrency || 1);
  return Math.max(1, Math.min(4, cores - 2));
};

const defaultHash = (device: EngineDeviceInfo, isNative: boolean): number => {
  if (!isNative) return 16;
  if (device.physicalMemoryMB >= 6000) return 128;
  if (device.physicalMemoryMB >= 3000) return 64;
  return 32;
};

/**
 * Drives one UCI engine. Searches run one at a time in request order; a search
 * always ends with its own `bestmove`, so output never mixes between requests.
 */
export class Engine {
  private transport: EngineTransport | null | undefined;
  private unsubscribe: (() => void) | null = null;
  private startPromise: Promise<void> | null = null;
  private waiter: Waiter | null = null;
  private queue: Job[] = [];
  private current: Job | null = null;
  private nextId = 1;
  private sentOptions = new Map<string, string>();
  private supportedOptions = new Map<string, { max?: number; min?: number }>();
  private preferred: { threads?: number; hash?: number } = {};
  private listeners = new Set<() => void>();
  private state: EngineState;

  constructor(private readonly transportFactory: () => EngineTransport | null = createTransport) {
    this.state = {
      status: 'idle',
      label: 'Stockfish',
      isNative: false,
      threads: 1,
      hash: 16,
      maxThreads: 1,
    };
  }

  // ---- state -------------------------------------------------------------

  getState = (): EngineState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(patch: Partial<EngineState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  isAvailable(): boolean {
    if (this.transport === undefined) this.transport = this.transportFactory();
    return this.transport !== null;
  }

  /** Threads / hash chosen in settings; undefined means automatic. */
  configure(preferred: { threads?: number; hash?: number }) {
    this.preferred = preferred;
    if (this.state.status === 'ready') {
      const { threads, hash } = this.resolveResources();
      this.setState({ threads, hash });
    }
  }

  private resolveResources(): { threads: number; hash: number } {
    const device = this.state.device ?? { hardwareConcurrency: 1, physicalMemoryMB: 2048 };
    const maxThreads = this.state.maxThreads;
    const threads = Math.max(
      1,
      Math.min(maxThreads, this.preferred.threads ?? defaultThreads(device, this.state.isNative)),
    );
    const hash = Math.max(1, this.preferred.hash ?? defaultHash(device, this.state.isNative));
    return { threads, hash };
  }

  // ---- lifecycle -----------------------------------------------------------

  /** Starts the engine once; later calls wait for the same start. */
  ensureReady(): Promise<void> {
    if (this.state.status === 'ready') return Promise.resolve();
    if (!this.startPromise) {
      this.startPromise = this.start().catch((error: unknown) => {
        this.startPromise = null;
        const message = error instanceof Error ? error.message : String(error);
        this.setState({ status: this.transport ? 'error' : 'unavailable', error: message });
        throw error;
      });
    }
    return this.startPromise;
  }

  private async start() {
    if (!this.isAvailable() || !this.transport) {
      throw new Error('The chess engine is not available in this build.');
    }
    const transport = this.transport;
    this.setState({
      status: 'starting',
      error: undefined,
      label: transport.label,
      isNative: transport.isNative,
    });

    this.unsubscribe?.();
    this.unsubscribe = transport.subscribe((lines) => {
      for (const raw of lines) {
        const line = raw.trim();
        if (line) this.handleLine(line);
      }
    });

    const device = await transport.start();
    this.setState({ device });

    // The native engine survives JS reloads and may still be searching:
    // stop it, then re-run the handshake.
    this.supportedOptions.clear();
    this.sentOptions.clear();
    await this.waitFor(
      () => {
        transport.send('stop');
        transport.send('uci');
      },
      (line) => line === 'uciok',
    );

    const threadsOption = this.supportedOptions.get('Threads');
    const maxThreads = threadsOption?.max
      ? Math.min(threadsOption.max, Math.max(1, device.hardwareConcurrency))
      : 1;
    this.setState({ maxThreads });
    const { threads, hash } = this.resolveResources();
    this.setOption('Threads', threads);
    this.setOption('Hash', hash);

    await this.waitFor(
      () => {
        transport.send('ucinewgame');
        transport.send('isready');
      },
      (line) => line === 'readyok',
    );

    this.setState({ status: 'ready', threads, hash });
    this.pump();
  }

  private waitFor(send: () => void, match: (line: string) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new Error('The chess engine did not respond.'));
      }, HANDSHAKE_TIMEOUT_MS);
      this.waiter = {
        match,
        resolve: () => {
          clearTimeout(timer);
          this.waiter = null;
          resolve();
        },
        reject,
        timer,
      };
      send();
    });
  }

  supportsOption(name: string): boolean {
    return this.supportedOptions.has(name);
  }

  private setOption(name: string, value: OptionValue) {
    if (!this.supportedOptions.has(name)) return;
    const text = String(value);
    if (this.sentOptions.get(name) === text) return;
    this.sentOptions.set(name, text);
    this.transport?.send(`setoption name ${name} value ${text}`);
  }

  // ---- searches ------------------------------------------------------------

  search(request: SearchRequest): SearchHandle {
    let job!: Job;
    const promise = new Promise<string[] | null>((resolve) => {
      job = {
        ...request,
        id: this.nextId++,
        lines: [],
        latestByPv: new Map(),
        lastUpdate: 0,
        started: false,
        cancelled: false,
        resolve,
      };
    });
    this.queue.push(job);

    this.ensureReady()
      .then(() => this.pump())
      .catch(() => {
        // Engine failed to start: fail every queued search.
        const pending = this.queue.splice(0);
        pending.forEach((queued) => queued.resolve(null));
      });

    return { promise, cancel: () => this.cancelJob(job) };
  }

  /** Cancels every queued and running search. */
  cancelAll() {
    for (const job of this.queue.splice(0)) {
      job.cancelled = true;
      job.resolve(null);
    }
    if (this.current) this.cancelJob(this.current);
  }

  private cancelJob(job: Job) {
    if (job.cancelled) return;
    job.cancelled = true;
    if (!job.started) {
      const index = this.queue.indexOf(job);
      if (index !== -1) this.queue.splice(index, 1);
      job.resolve(null);
      return;
    }
    // Running: its bestmove will arrive after `stop` and end it.
    this.transport?.send('stop');
  }

  private pump() {
    if (this.current || this.state.status !== 'ready' || !this.transport) return;
    const job = this.queue.shift();
    if (!job) return;

    this.current = job;
    job.started = true;

    const { threads, hash } = this.resolveResources();
    if (threads !== this.state.threads || hash !== this.state.hash) {
      this.setState({ threads, hash });
    }
    this.setOption('Threads', threads);
    this.setOption('Hash', hash);
    for (const [name, value] of Object.entries(job.options ?? {})) {
      this.setOption(name, value);
    }
    if (job.newGame) this.transport.send('ucinewgame');
    const moves = job.moves?.length ? ` moves ${job.moves.join(' ')}` : '';
    this.transport.send(`position fen ${job.fen}${moves}`);
    this.transport.send(`go ${job.go}`);
  }

  private handleLine(line: string) {
    if (this.waiter) {
      if (line.startsWith('id name ')) {
        this.setState({ idName: line.slice('id name '.length) });
      } else if (line.startsWith('option name ')) {
        this.recordOption(line);
      }
      if (this.waiter.match(line)) this.waiter.resolve();
      return;
    }

    const job = this.current;
    if (!job) return;

    if (line.startsWith('bestmove')) {
      job.lines.push(line);
      this.current = null;
      job.resolve(job.cancelled ? null : job.lines);
      this.pump();
      return;
    }

    if (job.cancelled || !line.startsWith('info')) return;
    if (line.includes('string')) {
      if (/ERROR/i.test(line)) this.setState({ error: line.replace(/^info string\s*/, '') });
      return;
    }
    if (!line.includes(' pv ')) return;

    job.lines.push(line);
    if (job.onUpdate) {
      const multiPv = /\smultipv (\d+)/.exec(line)?.[1] ?? '1';
      job.latestByPv.set(multiPv, line);
      const now = Date.now();
      if (now - job.lastUpdate >= UPDATE_INTERVAL_MS) {
        job.lastUpdate = now;
        job.onUpdate([...job.latestByPv.values()]);
      }
    }
  }

  private recordOption(line: string) {
    const match = /^option name (.+?) type (\S+)(.*)$/.exec(line);
    if (!match) return;
    const [, name, , rest] = match;
    const min = /\bmin (-?\d+)/.exec(rest)?.[1];
    const max = /\bmax (-?\d+)/.exec(rest)?.[1];
    this.supportedOptions.set(name, {
      min: min !== undefined ? Number(min) : undefined,
      max: max !== undefined ? Number(max) : undefined,
    });
  }
}

/** The app-wide engine. */
export const engine = new Engine();
