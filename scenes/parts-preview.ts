// Every part of the shop side by side, for checking shapes: `daedala render scenes/parts-preview.ts all --view persp`
import { graph } from 'daedala';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as S from './parts.ts';

// (what the parts are made by is part of the cache key: editing them cooks this again)
const made = createHash('sha256').update(readFileSync(new URL('./parts.ts', import.meta.url))).digest('hex').slice(0, 12);

export default graph('parts-preview', g => {
  const all = g.generate('all', { params: { made }, code: ({ kit }) => {
    const m = new kit.Mesh(), rand = S.random(7), put = (x, z, part) => m.add(part.move(x, 0, z));
    put(-2.6, -1.2, S.furnace(kit, rand)); put(-0.4, -1.2, S.gloryHole(kit, rand)); put(1.4, -1.2, S.shelves(kit, rand)); put(2.8, -1.2, S.pipeRack(kit, rand));
    put(-2.4, 0.6, S.marver(kit, rand)); put(-0.5, 0.6, S.bench(kit, rand)); put(1.3, 0.6, S.bucket(kit, rand)); put(2.6, -0.2, S.steelWindow(kit).move(0, 0.9, 0));
    put(1.7, 0.6, S.block(kit)); put(1.0, 1.0, S.jacks(kit)); put(1.5, 1.0, S.tweezers(kit)); put(1.9, 1.0, S.paddle(kit, rand)); put(-2.4, 1.4, S.turntable(kit)); put(0.6, 1.2, S.strip(kit).move(0, 0.1, 0));
    return m;
  } });
  g.output(all);
});
