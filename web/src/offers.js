// What a visitor may choose for a bowl of their own, and what that is to the making. What each glass takes out of light is measured (glasses.js, and the engine's cobalt); chosen, beside photographs of such work: how strong each is taken (times: for the colour lies some 0.05 to 0.3 mm thick on these bowls, where a studio may lay it on several times as thick), the mixtures, and the sky.
// (of: which measured glass it is, where it is not the one of its own name; trace: and how much of another is in it. New ones go at the end: a link tells a glass by its place here)
// (low: the sun has just gone down in the window, where the film has its blue evening: warm glass held up to blue light goes brown, there as here)
// (hot: what it looks like while the bowl is still at some 480 C, where that is another colour: worked out from the same measurements, a fifth of a millimetre thick)
import { mixture } from 'daedala/solvers/glassoptics';
import { GLASSES } from './glasses.js';

export const GLASS = {
  cobalt: { name: 'Cobalt', says: 'a trace of the metal makes this blue', times: 1 },
  turquoise: { name: 'Turquoise', says: 'copper colours it', times: 3, hot: 'greener' },
  emerald: { name: 'Emerald', says: 'chromium, with some copper', times: 2 },
  chromium: { name: 'Leaf green', says: 'chromium alone', times: 2 },
  yellow: { name: 'Yellow', says: 'the finest crystals of cadmium and sulfur', times: 1, low: true, hot: 'golden' },
  marigold: { name: 'Marigold', says: 'cadmium and sulfur, with a little selenium', times: 1, low: true, hot: 'almost red' },
  orange: { name: 'Orange', says: 'cadmium and sulfur, with more selenium', times: 1, low: true, hot: 'dark red' },
  red: { name: 'Red', says: 'selenium and cadmium, as in old traffic lights', times: 1.2, low: true, hot: 'almost black' },
  cranberry: { name: 'Cranberry', says: 'gold makes it pink', times: 3.2, low: true },
  violet: { name: 'Violet', says: 'gold and cobalt together', times: 1.6 },
  amber: { name: 'Amber', says: 'iron and sulfur, as in a brown bottle', times: 3.5, low: true },
  nearblack: { name: 'Black', says: 'and grey where it is thin', times: 1 },
  smoke: { name: 'Smoke', says: 'black, much thinned, with a trace of cobalt', of: 'nearblack', times: 0.17, trace: ['cobalt', 0.05] },
  clear: { name: 'Clear', says: 'no colour at all: only light', times: 1 },
};
// How it is crushed (making.js, CRUSHED: the film's own is the second)
export const GRAIN = {
  fine: { name: 'Fine', says: 'an even mist of colour', strew: { many: 12000, sizes: [0.0009, 0.0017, 1.5], bare: 0, loose: [0.0008, 0.0016, 1.6], heaped: 1.6, sand: 0.45 } },
  crushed: { name: 'Crushed', says: 'small spots that run together', strew: {} },
  coarse: { name: 'Coarse', says: 'large soft patches, clear glass between them', strew: { many: 230, sizes: [0.0050, 0.0110, 1.2], bare: 0.52, loose: [0.0030, 0.0110, 1.4], heaped: 0.3 } },
  spots: { name: 'Spots', says: 'a few large grains, adrift in clear glass', strew: { many: 240, sizes: [0.0040, 0.0095, 1.3], bare: 0.72, loose: [0.0030, 0.0095, 1.4], heaped: 0.045 } },
};
// Copper: grains of goldstone among them, clear glass full of tiny plates of copper. Gold: pieces torn from leaves of it, over them
const FLECKS = { many: 760, sizes: [0.0008, 0.0050, 2.4], among: 0.14 }, LEAF = { many: 44, sizes: [0.018, 0.048, 0.8], loose: 11 };
// (SUNSET: the mean of its light, beside the blue evening's, by colour. How the sky itself looks then: shop.js, SETS)
const SUNSET = [2.6, 1.15, 0.42];

// (what the choosing opens on: of all that can be chosen the one that turns out well whatever is done with it, and not the film's own bowl over again)
export const USUAL = { glass: 'cobalt', second: null, grain: 'coarse', rods: true, copper: false, gold: false };
// (second: another glass beside the first, which goes to the lip, as the first goes to the foot. BESIDE: which one comes, until another is chosen; chosen by eye, on finished bowls)
export const BESIDE = { cobalt: 'turquoise', turquoise: 'violet', emerald: 'turquoise', chromium: 'yellow', yellow: 'orange', marigold: 'red', orange: 'yellow', red: 'marigold', cranberry: 'violet', violet: 'cranberry', amber: 'marigold', nearblack: 'orange', smoke: 'cobalt', clear: 'cobalt' };
// all of it as the making wants it: { dye, other, strew, wear, evening, words: what is said in some of its shots instead of what is said of every bowl }. own: which lot of grains it is (making.js, strewn), 1 to LOTS, for no two bowls are strewn alike; 0: the film's
export const LOTS = 4095;
// (rolled: how far it was rolled over it, where that is known already: making/letter.js)
export function asked({ glass, second = null, grain, rods, copper, gold, rolled = null, own: lot = 0 }) {
  const dye = name => { const { times, of = name, trace = null } = GLASS[name], own = GLASSES[of], much = own && { ...own, absorb: (nm, celsius) => own.absorb(nm, celsius) * times }; return trace ? mixture(much, ...trace) : much ?? name; }, low = [glass, ...(second ? [second] : [])].map(n => +!!GLASS[n].low), warm = low.reduce((a, b) => a + b) / low.length;   // (warm: of two glasses, where only one wants the pale sky, it is half as pale)
  const turns = [glass, second].find(n => n && GLASS[n].hot);
  return { dye: dye(glass), other: second && dye(second), strew: { ...GRAIN[grain].strew, metal: copper ? FLECKS : null, leaf: gold ? LEAF : null, two: !!second, own: lot }, wear: copper ? 'copper' : gold ? 'gold' : null, rods, rolled, words: turns ? { through: `Still hot, so the ${GLASS[turns].name.toLowerCase()} looks ${GLASS[turns].hot}`, stone: `Cold, the ${GLASS[turns].name.toLowerCase()} is back. Set out in the sun` } : null, evening: warm ? [...SUNSET.map(v => 1 + (v - 1) * warm), warm] : null };
}
// what is said of the last thing somebody chose: what: 'glass', 'second', 'grain', 'rods', 'copper' or 'gold'
export const tells = (what, c) => { if (c.second && (what === 'glass' || what === 'second')) return `${GLASS[c.glass].name} at the foot, ${GLASS[c.second].name.toLowerCase()} at the lip`; if (what === 'second') return `${GLASS[c.glass].name} alone`; const g = what === 'glass' ? GLASS[c.glass] : what === 'grain' ? GRAIN[c.grain] : null; return g ? `${g.name}: ${g.says}` : what === 'rods' ? (c.rods ? 'White rods: stripes for the pipe to wind' : 'No rods: the colour alone') : what === 'gold' ? (c.gold ? 'Gold leaf: it tears as the glass grows' : 'No gold') : c.copper ? 'Copper flecks: tiny mirrors in the glass' : 'No copper'; };
// what a swatch shows: the finished bowl of that glass in that grain, from above, by the light of the window (scripts/swatches.mjs)
export const swatch = (glass, grain) => `./glass/${glass}-${grain}.jpg`;
