// How finely the film is drawn: as finely as this machine can in time, on the screen and in the window that the page is in now. main.js draws, times
// and tells; here is only the reckoning, with no clock and no picture (test/pace.test.js tries it).
//
// How finely is one number, from 1 down to `least`. On an ordinary screen 1 is two light paths a pixel, and the first step down is one path, the picture
// as large as before: half the work (a shot that asks for one path itself starts there). From there on the picture gets smaller, down to two thirds; and to some 400,000 pixels in all, where a
// machine would not come to 40 pictures a second otherwise. (Two paths on a picture three quarters as large took as long as one on a whole one, and was twice as far from a finely drawn picture,
// in each of 25 moments of the film.) On a dense screen it is one path throughout, and the picture gets smaller, down to two fifths each way; and to little more than a quarter, where a machine
// would not come to 40 pictures a second otherwise. A shot can say that it bears more than that (`coarse`: three tenths, say, where everything glows and hardly an edge is sharp): then
// it is drawn so from the start, rather than late.
//
// What is known of a shot: how long a picture of it took, whole and with one path a pixel, and how many pixels that had; and how much less finely than that
// makes of it it has had to be drawn since, because frames came late. All else is worked out anew whenever it is asked for: so another window, another
// screen or a better timing leaves nothing behind to be put right.
//
// createPace(shots, { paths }) -> {
//   screen({ dense, pixels }) -> whether that is news: the screen the page is on now, and how many pixels a whole picture has there
//   timed(shot, ms, size): a picture of it, so large each way (1: whole) and with one path a pixel, took so long
//   plan(shot) -> { at, most, least }: how finely it begins, how finely it is drawn at most, and how coarsely
//   went(shot, k): it has been moved to k since, by late frames or by room to spare
//   drawing(), done(shot, t, k, ms) -> whether that is news: a picture is being drawn, t seconds into the shot; and the card has finished it, ms after it was begun
//   felt(ms, drawn) -> what a wait between two pictures counts as, at 60 a second: ms, where the screen shows as many (drawn: whether there was anything to draw meanwhile)
//   beat(waits): waits between two pictures while there was next to nothing to draw, as the page loads
//   rest(shot): how many light paths a pixel a picture gets that stands still
//   paths(k, shot), size(k), plain, least }: how many light paths a pixel, and how large the picture, each way, at k; as many paths as it has at the most; and the lowest k there is
const clamp = (v, a, b) => Math.min(Math.max(v, a), b), middle = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const FRAME = 1000 / 60, ROOM = 16;   // ms: what one picture has at 60 a second, and how long a planned one may take, from when it is begun until the card is done with it: some 1.5 ms of that overlap with the next (a Mac mini kept up with pictures that took 17.5)
const share = pixels => 0.1 + 0.9 * pixels;   // how long a picture takes that has only so many of the pixels: nine tenths of the time go with them, in a smaller window and drawn less finely alike (timed in seven shots, with a fifth to all of 6 million pixels: 0.04 to 0.13 stay)
const SOFT = 0.40, SLOW = 25;   // on a dense screen: no coarser than this, or than the shot says it bears (its `coarse`), unless a picture took more than so many ms even then
const FIRM = 0.65, FEW = 4e5;   // the same for an ordinary screen, and how many pixels a picture has there at the least where it did (on 1920 x 1080 that is 0.44 each way. A card a quarter as fast as a Mac mini's came to 12 to 20 pictures a second at 0.65)
const REST = 300;   // ms that a picture may take that then stands still (chosen)
const FRAMES = 8;   // so many pictures one after the other are timed as a shot plays past the moment it was timed at before

export function createPace(shots, { paths = 0 } = {}) {
  let dense = false, whole = 1, last = null, beat = FRAME, light = [], waits = []; const known = new Map(shots.map(s => [s.name, { took: null, lower: 1, seen: [] }]));
  const plain = () => paths || (dense ? 1 : 2), pair = () => plain() === 2, least = () => (pair() ? 0.55 : dense ? 0.28 : 0.65);
  // (worth: how large a picture with one path a pixel takes as long)
  const size = k => (pair() ? Math.min(k + 0.1, 1) : k), pathsAt = (k, s) => (pair() ? (k > 0.95 && (s?.samples ?? 2) > 1 ? 2 : 1) : plain());
  const worth = k => (pair() && k > 0.95 ? 1.4 : size(k)), stepOf = (w, low) => (pair() ? (w > 1.39 ? 1 : clamp(Math.min(w, 1) - 0.1, low, 0.9)) : clamp(w, low, 1));
  const costs = (t, pixels) => t.ms * share(pixels / t.pixels);
  // (a shot there was no time for at the start is taken to be as slow as the slowest of the others, until it has been played)
  const cost = (name, pixels) => { const { took } = known.get(name); return took ? costs(took, pixels) : [...known.values()].reduce((most, k) => (k.took ? Math.max(most ?? 0, costs(k.took, pixels)) : most), null); };
  const lowest = s => { const ms = cost(s.name, whole); return pair() && ms !== null && ms * share(FIRM ** 2) >= SLOW ? clamp(Math.sqrt(FEW / whole), 0.28, FIRM) - 0.1 : least(); };
  const most = s => {
    const ms = cost(s.name, whole); if (ms === null || (pair() && (s.samples ?? 2) > 1 && ms * 1.9 < ROOM)) return 1;
    const w = Math.floor(Math.sqrt(clamp((ROOM / ms - share(0)) / (1 - share(0)), 0.01, 1)) * 20 + 1e-6) / 20; return stepOf(dense && ms * share(SOFT ** 2) < SLOW ? Math.max(w, s.coarse ?? SOFT) : w, lowest(s));
  };
  return {
    get told() { return Object.fromEntries([...known].map(([n, k]) => [n, { took: k.took && +costs(k.took, whole).toFixed(1), seen: k.seen.length ? +middle(k.seen).toFixed(1) : null, lower: +k.lower.toFixed(2) }])); },
    get plain() { return plain(); }, get least() { return least(); }, paths: pathsAt, size, most, plan: s => { const top = most(s), low = lowest(s); return { at: stepOf(worth(top) * known.get(s.name).lower, low), most: top, least: low }; },
    // (a tenth of the pixels more or less, as when a phone's address bar slides away, is no news)
    screen(is) { if (is.dense === dense && Math.abs(Math.sqrt(is.pixels / whole) - 1) < 0.05) return false; dense = is.dense; whole = is.pixels; return true; },
    timed(s, ms, size = 1) { known.get(s.name).took = { ms: ms / share(size ** 2), pixels: whole }; },
    went(s, k) { known.get(s.name).lower = Math.min(worth(k) / worth(most(s)), 1); },
    drawing() { last = null; },
    done(s, t, k, ms) {
      last = ms; const q = known.get(s.name), past = t - s.secs * (s.heavy ?? 0.5); if (past < 0) q.seen = []; if (past < 0 || past > 0.3 || q.seen.length >= FRAMES) return false;
      q.seen.push(ms / (pathsAt(k, s) > 1 ? 1.9 : 1) / share(size(k) ** 2)); if (q.seen.length < FRAMES) return false;
      // (a card that was busy at the start, with another page or another program, made every shot look slow, and each would be drawn too coarsely for good. So a quicker time takes the place of the one before, if it is quicker by a sixth or more: by less than that the two ways of timing differ)
      const again = { ms: middle(q.seen), pixels: whole }; if (q.took && costs(again, whole) > costs(q.took, whole) / 1.2) return false; q.took = again; return true;
    },
    // The screen has a beat of its own. A phone that spares its battery shows 30 pictures a second, other screens 50: drawn less finely those would come no sooner, and yet, taken for late, they were drawn more coarsely second by second. How long the card works doesn't tell it: at 30 a second a card slows its clock, and takes twice as long
    // for the same. What tells it is how long one waits where there is little to draw, or nothing: a wait twice as long as the work in it is the screen's. (On one that shows 60, work of 17 to 33 ms makes a wait of 33: never twice as long)
    felt(ms, drawn = true) {
      if (!drawn || (last !== null && last < ms / 2)) { light.push(ms); if (light.length > 15) light.shift(); if (light.length > 7) beat = Math.max(middle(light), FRAME); }
      waits.push(ms); if (waits.length > 15) waits.shift(); if (waits.length > 7 && middle(waits) < beat * 0.9) { beat = Math.max(middle(waits), FRAME); light = []; }
      return ms <= beat * 1.05 ? Math.min(ms, FRAME) : ms * FRAME / beat;
    },
    beat(ms) { if (ms.length > 15) beat = Math.max([...ms].sort((a, b) => a - b)[ms.length >> 2], FRAME); },   // (a page that loads has long pieces of work in it too: not the middle one, but the one a quarter up)
    rest(s) { const ms = cost(s.name, whole); return ms === null ? plain() : Math.round(clamp(REST / ms, plain(), 16)); },   // (16: with 8, on an ordinary screen, the sun mirrored in a waved wall was a dotted line)
  };
}
