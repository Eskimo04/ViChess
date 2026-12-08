#!/usr/bin/env node
/**
 * Renders the ViChess app icon, Android adaptive icon layers, splash image and
 * web favicon into assets/images/ from the SVG drawn below.
 *
 * The knight is the "cburnett" knight by Colin M.L. Burnett (GPLv2+ / BSD /
 * GFDL), the same artwork as the board's default piece set.
 *
 *   node scripts/build-icons.mjs
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'assets', 'images');
mkdirSync(out, { recursive: true });

const SIZE = 1024;
const TOP = '#4DB0DC';
const BOTTOM = '#1D5E86';
const INK = '#123A52';

// The cburnett knight lives in a 45x45 box; its visible bounds are roughly
// x 6..38.5, y 8..39.5, so its centre is about (22.25, 23.75).
function knight({ scale, cx, cy, fill = '#FFFFFF', ink = INK, details = true }) {
  const tx = cx - 22.25 * scale;
  const ty = cy - 23.75 * scale;
  const stroke = details ? ink : fill;
  return `
  <g transform="translate(${tx} ${ty}) scale(${scale})" fill="none" fill-rule="evenodd"
     stroke="${stroke}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
    <path fill="${fill}" d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/>
    <path fill="${fill}" d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/>
    ${
      details
        ? `<path fill="${ink}" stroke="none" d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0zm5.433-9.75a.5 1.5 30 1 1-.866-.5.5 1.5 30 1 1 .866.5z"/>`
        : ''
    }
  </g>`;
}

function checker(opacity) {
  // A faint 8x8 board in the lower part of the icon.
  const cells = [];
  const cell = SIZE / 8;
  for (let row = 4; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if ((row + col) % 2 === 0) {
        cells.push(`<rect x="${col * cell}" y="${row * cell}" width="${cell}" height="${cell}"/>`);
      }
    }
  }
  return `<g fill="#FFFFFF" opacity="${opacity}" mask="url(#fade)">${cells.join('')}</g>`;
}

const defs = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="${TOP}"/>
      <stop offset="1" stop-color="${BOTTOM}"/>
    </linearGradient>
    <linearGradient id="fadeGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.45" stop-color="#000"/>
      <stop offset="1" stop-color="#FFF"/>
    </linearGradient>
    <mask id="fade"><rect width="${SIZE}" height="${SIZE}" fill="url(#fadeGrad)"/></mask>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="14"/>
      <feOffset dy="16"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.35"/></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${defs}${body}</svg>`;

const background = `<rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>${checker(0.07)}`;

const files = {
  // iOS / generic icon: full bleed, iOS rounds the corners itself.
  'icon.png': svg(`${background}<g filter="url(#shadow)">${knight({ scale: 15, cx: 512, cy: 500 })}</g>`),
  // Android adaptive icon: the launcher crops to the middle ~66%.
  'android-icon-background.png': svg(background),
  'android-icon-foreground.png': svg(`<g filter="url(#shadow)">${knight({ scale: 11, cx: 512, cy: 500 })}</g>`),
  'android-icon-monochrome.png': svg(knight({ scale: 11, cx: 512, cy: 500, details: false })),
  // Splash: drawn on the app's dark background.
  'splash-icon.png': svg(knight({ scale: 18, cx: 512, cy: 500, fill: '#FFFFFF', ink: '#111215' })),
};

// iOS rejects app icons with an alpha channel, even a fully opaque one.
const OPAQUE = new Set(['icon.png', 'android-icon-background.png']);

for (const [name, content] of Object.entries(files)) {
  let image = sharp(Buffer.from(content));
  if (OPAQUE.has(name)) image = image.flatten({ background: BOTTOM }).removeAlpha();
  await image.png().toFile(path.join(out, name));
  console.log(`wrote assets/images/${name}`);
}

await sharp(Buffer.from(files['icon.png'])).resize(48, 48).png().toFile(path.join(out, 'favicon.png'));
console.log('wrote assets/images/favicon.png');
