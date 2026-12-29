// The stone's surface alone, drawn anew: web/public/data/stone-a.webp and what shop.json says of them. (bake.mjs draws it with all the rest; the shop's light need not be worked out again for it)
//   node scripts/stone.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { keep, stone } from './lib/surfaces.mjs';

const DATA = new URL('../web/public/data/', import.meta.url).pathname, kept = await keep(sharp, 'stone', stone(1024), DATA + 'stone'), meta = JSON.parse(readFileSync(DATA + 'shop.json', 'utf8'));
meta.wear.stone = kept.about; writeFileSync(DATA + 'shop.json', JSON.stringify(meta)); console.log(`${(kept.bytes / 1000).toFixed(0)} kB`);
