// Join pictures into one sheet, for looking at many at once: contact(files, out, { cols, width }); out ends in .png or .jpg
import sharp from 'sharp';
export async function contact(files, out, { cols = 3, width = 640 } = {}) {
  const tiles = await Promise.all(files.map(async f => { const b = await sharp(f).resize({ width }).png().toBuffer(), m = await sharp(b).metadata(); return { b, h: m.height }; })), h = Math.max(...tiles.map(t => t.h)), rows = Math.ceil(files.length / cols);
  await sharp({ create: { width: cols * width, height: rows * h, channels: 3, background: '#000' } }).composite(tiles.map((t, i) => ({ input: t.b, left: (i % cols) * width, top: Math.floor(i / cols) * h }))).toFile(out);
}
if (process.argv[1]?.endsWith('contact.mjs')) { const [out, cols, width, ...files] = process.argv.slice(2); await contact(files, out, { cols: +cols, width: +width }); }
