#!/usr/bin/env node
/**
 * Copies an extracted Stockfish source tree into the native module and applies
 * the small patches ViChess needs to embed the engine inside an app process.
 *
 * Usage: node scripts/vendor-stockfish.mjs <path-to-extracted-Stockfish-sf_XX>
 *
 * Patches (all guarded by the VICHESS_EMBEDDED define, so the code is unchanged
 * for normal builds):
 *  1. uci.h / uci.cpp: a malformed command no longer calls std::exit(), which
 *     would kill the whole app. The error is printed as an "info string".
 *  2. nnue/network.cpp: a missing network no longer calls exit(); the error is
 *     reported and the JS layer refuses to analyse.
 *  3. shm.h: system-wide POSIX shared memory (sockets in /tmp) is disabled. It is
 *     not available inside the iOS sandbox; Stockfish falls back to local memory.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const src = process.argv[2];
if (!src || !existsSync(join(src, 'src', 'uci.cpp'))) {
  console.error('Usage: node scripts/vendor-stockfish.mjs <path-to-extracted-Stockfish>');
  process.exit(1);
}

const dest = join(import.meta.dirname, '..', 'modules', 'vichess-stockfish', 'cpp', 'stockfish');
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });

const SKIP = new Set(['main.cpp', 'Makefile']);
const SKIP_DIRS = new Set(['universal']);

function copyTree(from, to) {
  for (const entry of readdirSync(from)) {
    const full = join(from, entry);
    const target = join(to, entry);
    if (statSync(full).isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      mkdirSync(target, { recursive: true });
      copyTree(full, target);
    } else if (!SKIP.has(entry)) {
      cpSync(full, target);
    }
  }
}
copyTree(join(src, 'src'), dest);
for (const f of ['Copying.txt', 'AUTHORS', 'README.md']) {
  if (existsSync(join(src, f))) cpSync(join(src, f), join(dest, f));
}

function patch(file, from, to) {
  const path = join(dest, file);
  const text = readFileSync(path, 'utf8');
  if (!text.includes(from)) {
    console.error(`Patch failed: pattern not found in ${file}:\n${from}`);
    process.exit(1);
  }
  writeFileSync(path, text.replace(from, to));
  console.log(`patched ${file}`);
}

patch(
  'uci.h',
  '    [[noreturn]] void terminate_on_critical_error(const std::string& message);',
  `#ifdef VICHESS_EMBEDDED
    void terminate_on_critical_error(const std::string& message);
#else
    [[noreturn]] void terminate_on_critical_error(const std::string& message);
#endif`,
);

patch(
  'uci.cpp',
  `              << sync_endl;
    std::exit(1);
}`,
  `              << sync_endl;
#ifndef VICHESS_EMBEDDED
    std::exit(1);
#endif
}`,
);

patch(
  'nnue/network.cpp',
  `            f(msg);
        }

        exit(EXIT_FAILURE);
    }`,
  `            f(msg);
        }

#ifdef VICHESS_EMBEDDED
        return;
#else
        exit(EXIT_FAILURE);
#endif
    }`,
);

patch(
  'shm.h',
  `#if (defined(__linux__) && !defined(__ANDROID__)) || defined(__APPLE__) || defined(__FreeBSD__) \\
  || defined(__OpenBSD__) || defined(__NetBSD__) || defined(__DragonFly__)`,
  `#if ((defined(__linux__) && !defined(__ANDROID__)) || defined(__APPLE__) || defined(__FreeBSD__) \\
  || defined(__OpenBSD__) || defined(__NetBSD__) || defined(__DragonFly__)) \\
  && !defined(VICHESS_EMBEDDED)`,
);

const evaluate = readFileSync(join(dest, 'evaluate.h'), 'utf8');
const net = evaluate.match(/#define EvalFileDefaultName "(nn-[0-9a-f]{12}\.nnue)"/)?.[1];
if (!net) {
  console.error('Could not find EvalFileDefaultName in evaluate.h');
  process.exit(1);
}
writeFileSync(
  join(import.meta.dirname, '..', 'modules', 'vichess-stockfish', 'nnue.json'),
  JSON.stringify({ network: net }, null, 2) + '\n',
);

const files = [];
(function walk(d) {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(relative(dest, p).split(sep).join('/'));
  }
})(dest);
console.log(`Vendored ${files.length} files. Default network: ${net}`);
