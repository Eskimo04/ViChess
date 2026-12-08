import { describe, expect, it } from '@jest/globals';

import { Engine } from '@/lib/engine/engine';
import type { EngineTransport } from '@/lib/engine/types';

/**
 * A scripted UCI engine: answers the handshake and finishes each `go` when
 * the test calls `finishSearch`.
 */
class FakeTransport implements EngineTransport {
  label = 'Fake';
  isNative = true;
  sent: string[] = [];
  private listener: ((lines: string[]) => void) | null = null;
  searching = false;

  async start() {
    return { hardwareConcurrency: 8, physicalMemoryMB: 8000 };
  }

  subscribe(listener: (lines: string[]) => void) {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  emit(...lines: string[]) {
    this.listener?.(lines);
  }

  send(command: string) {
    this.sent.push(command);
    if (command === 'uci') {
      setTimeout(() =>
        this.emit(
          'id name Stockfish 19',
          'option name Threads type spin default 1 min 1 max 1024',
          'option name Hash type spin default 16 min 1 max 33554432',
          'option name MultiPV type spin default 1 min 1 max 256',
          'option name UCI_Elo type spin default 1320 min 1320 max 3190',
          'uciok',
        ),
      );
    } else if (command === 'isready') {
      setTimeout(() => this.emit('readyok'));
    } else if (command.startsWith('go')) {
      this.searching = true;
    } else if (command === 'stop' && this.searching) {
      setTimeout(() => this.finishSearch('e2e4'));
    }
  }

  finishSearch(bestMove: string) {
    this.searching = false;
    this.emit(`bestmove ${bestMove}`);
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('Engine', () => {
  it('performs the handshake and sets threads and hash', async () => {
    const transport = new FakeTransport();
    const engine = new Engine(() => transport);
    await engine.ensureReady();
    expect(engine.getState().status).toBe('ready');
    expect(engine.getState().idName).toBe('Stockfish 19');
    expect(transport.sent.slice(0, 2)).toEqual(['stop', 'uci']);
    expect(transport.sent).toContain('setoption name Threads value 4');
    expect(transport.sent).toContain('setoption name Hash value 128');
  });

  it('runs searches one after another and returns their lines', async () => {
    const transport = new FakeTransport();
    const engine = new Engine(() => transport);
    const first = engine.search({ fen: 'f1', go: 'depth 10', options: { MultiPV: 3 } });
    const second = engine.search({ fen: 'f2', go: 'depth 12', options: { MultiPV: 3 } });
    await engine.ensureReady();
    await flush();

    expect(transport.sent.filter((c) => c.startsWith('go'))).toEqual(['go depth 10']);
    transport.emit('info depth 10 multipv 1 score cp 20 pv e2e4');
    transport.finishSearch('e2e4');
    expect(await first.promise).toEqual(['info depth 10 multipv 1 score cp 20 pv e2e4', 'bestmove e2e4']);

    await flush();
    expect(transport.sent.filter((c) => c.startsWith('go'))).toEqual(['go depth 10', 'go depth 12']);
    // MultiPV did not change, so it was sent only once
    expect(transport.sent.filter((c) => c.includes('MultiPV'))).toHaveLength(1);
    transport.finishSearch('d2d4');
    expect(await second.promise).toEqual(['bestmove d2d4']);
  });

  it('cancels queued and running searches without mixing output', async () => {
    const transport = new FakeTransport();
    const engine = new Engine(() => transport);
    await engine.ensureReady();

    const running = engine.search({ fen: 'f1', go: 'depth 30' });
    const queued = engine.search({ fen: 'f2', go: 'depth 30' });
    const next = engine.search({ fen: 'f3', go: 'depth 5' });
    await flush();

    queued.cancel();
    expect(await queued.promise).toBeNull();

    running.cancel();
    expect(await running.promise).toBeNull();
    expect(transport.sent).toContain('stop');

    await flush();
    const positions = transport.sent.filter((c) => c.startsWith('position'));
    expect(positions).toEqual(['position fen f1', 'position fen f3']);
    transport.emit('info depth 5 multipv 1 score cp 1 pv a2a3');
    transport.finishSearch('a2a3');
    expect(await next.promise).toEqual(['info depth 5 multipv 1 score cp 1 pv a2a3', 'bestmove a2a3']);
  });

  it('ignores unsupported options and reports updates', async () => {
    const transport = new FakeTransport();
    const engine = new Engine(() => transport);
    await engine.ensureReady();
    const updates: string[][] = [];
    const handle = engine.search({
      fen: 'f1',
      go: 'depth 3',
      options: { 'Not An Option': 1, UCI_Elo: 1500 },
      onUpdate: (lines) => updates.push(lines),
    });
    await flush();
    expect(transport.sent.some((c) => c.includes('Not An Option'))).toBe(false);
    expect(transport.sent).toContain('setoption name UCI_Elo value 1500');
    transport.emit('info depth 1 multipv 1 score cp 5 pv e2e4');
    transport.finishSearch('e2e4');
    await handle.promise;
    expect(updates[0]).toEqual(['info depth 1 multipv 1 score cp 5 pv e2e4']);
  });

  it('reports a missing engine', async () => {
    const engine = new Engine(() => null);
    await expect(engine.ensureReady()).rejects.toThrow();
    expect(engine.getState().status).toBe('unavailable');
    const handle = engine.search({ fen: 'f', go: 'depth 1' });
    expect(await handle.promise).toBeNull();
  });
});
