#!/usr/bin/env node
/**
 * Downloads the Stockfish NNUE network that ViChess bundles into the app
 * (modules/vichess-stockfish/nnue-assets/nnue/<network>.nnue) and checks its
 * SHA-256: Stockfish names each network after the first 12 hex digits of it.
 *
 *   npm run fetch-nnue                 download from the official sources
 *   npm run fetch-nnue -- --from FILE  use a network file you already have
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, copyFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const moduleDir = path.join(root, 'modules', 'vichess-stockfish');
const { network } = JSON.parse(readFileSync(path.join(moduleDir, 'nnue.json'), 'utf8'));
const outDir = path.join(moduleDir, 'nnue-assets', 'nnue');
const target = path.join(outDir, network);
const match = /^nn-([0-9a-f]{12})\.nnue$/.exec(network);
if (!match) {
  console.error(`Unexpected network name in nnue.json: ${network}`);
  process.exit(1);
}
const expectedPrefix = match[1];

const SOURCES = [
  `https://tests.stockfishchess.org/api/nn/${network}`,
  `https://github.com/official-stockfish/networks/raw/master/${network}`,
];

function sha256(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(file)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

async function isValid(file) {
  if (!existsSync(file) || statSync(file).size < 1024 * 1024) return false;
  return (await sha256(file)).startsWith(expectedPrefix);
}

async function download(url, dest) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ViChess build script' }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  if (await isValid(target)) {
    console.log(`${network} is already in place.`);
    return;
  }
  for (const name of readdirSync(outDir)) {
    rmSync(path.join(outDir, name), { force: true });
  }

  const temp = `${target}.part`;
  const fromIndex = process.argv.indexOf('--from');
  if (fromIndex !== -1) {
    const source = process.argv[fromIndex + 1];
    if (!source) throw new Error('--from needs a file path');
    copyFileSync(source, temp);
    if (!(await isValid(temp))) {
      rmSync(temp, { force: true });
      throw new Error(`${source} is not ${network} (SHA-256 mismatch)`);
    }
  } else {
    let ok = false;
    for (const url of SOURCES) {
      try {
        console.log(`Downloading ${network} from ${new URL(url).host}...`);
        await download(url, temp);
        if (await isValid(temp)) {
          ok = true;
          break;
        }
        console.warn('  checksum mismatch, trying the next source');
      } catch (error) {
        console.warn(`  failed: ${error.message}`);
      }
      rmSync(temp, { force: true });
    }
    if (!ok) throw new Error(`Could not download ${network}`);
  }
  renameSync(temp, target);
  console.log(`Saved ${path.relative(root, target)} (${(statSync(target).size / 1e6).toFixed(1)} MB)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
