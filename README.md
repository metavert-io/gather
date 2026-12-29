# Gather

![A finished glass bowl on a round stone table in low morning sun, clear glass with cobalt-blue flecks and wound white stripes, throwing a long shadow with a net of blue light in it](media/bowl.jpg)

A glass bowl made in front of you, from the furnace to the morning sun, made with
[Daedala](https://github.com/metavert-io/daedala) and shown live in three.js WebGPU. Molten glass is gathered on a pipe, rolled
in crushed blue glass, striped with white rods, twisted, blown, broken off, spun open and left in the kiln overnight. Then you
make your own. Nobody is in it: the tools move by themselves.

https://github.com/user-attachments/assets/2302feab-a8d9-4581-a7dc-9a6afeb84ad5

**See it live** at [demos.metavert.io/gather](https://demos.metavert.io/gather/index.html), in a browser with WebGPU, and more
about it at [metavert.io/3dweb/gather](https://metavert.io/3dweb/gather).

**The film** takes 2 minutes 17 seconds. The bar at the bottom runs it either way, and dragging looks round.
**Make your own** hands you the glass: choose from fourteen colours, how finely the glass is crushed, and white rods, copper
flecks or gold leaf. Then roll it, wind it, blow it and spin it open. The page works out the hot glass while you handle it, so
the bowl follows from what you did. A link holds the whole piece, and whoever opens it can watch it being made. The page has no
server and sends nothing anywhere.

## What is simulated

| What | How |
|---|---|
| The glass, in one unbroken run from the gather to the finished bowl: a thick liquid that stiffens as it cools, with its weight, surface tension, the air blown in, the turning and the tools that touch it | `daedala/solvers/hotglass`, recorded for the film and run live beside the page for your own bowl |
| Its heat, through its whole thickness: lost by glowing, to the air and to cold steel, and taken up in the fire | `daedala/solvers/hotglass` |
| Its colour and its glow, from measured absorption spectra: why blue glass glows orange in the fire, and why the blue comes back as it cools | `daedala/solvers/glassoptics` |
| Light through both walls for every pixel, with the coloured chips, white rods and metal in them | `daedala/nodes/glass`, `daedala/solvers/piecefield`, `daedala/solvers/turned` |
| The glow inside the wall that lights the white stripes, and the pattern of light the bowl throws on the table | `daedala/solvers/glasslight`, `daedala/solvers/glasscaustics` |
| The light in the workshop, path-traced beforehand | `daedala/solvers/lightbake` |
| The bowl rolling onto its foot in the kiln, let down by a wooden paddle | this project's own rigid-body run (`scripts/rolls.mjs`) |

Drawn or chosen, not simulated: the tools' paths and the cameras, the pipe going into the melt, the small unevenness of handmade
glass, the crack at the neck, and the steam. [How it works](docs/how-it-works.md) has the full list, and where the film is sped up.

## Daedala features used

- **Solvers:** `daedala/solvers/hotglass`, `glassoptics`, `glasslight`, `glasscaustics`, `piecefield`, `turned`, `lightbake`.
- **Page nodes:** `daedala/nodes/glass`.
- **Page modules:** `daedala/perf` (dynamic resolution), `daedala/perf/shaderlets`, `daedala/vite`.
- **Ops in its scenes:** `generate` (the shop, its furnace, kiln and tools, built with `daedala/kit`).

## Pictures

![A glowing orange cylinder of glass on a pipe, rolled over a bed of crushed cobalt glass, dark chips stuck to its lower half](media/frit.jpg)

Rolled over crushed blue glass.

![The glass held at its tip by steel tweezers, its white stripes winding into a spiral round the point](media/twist.jpg)

One end is held while the other turns.

![The bowl spinning on its rod, its glowing orange rim flung wide and the pattern inside blurred by the turning](media/spin.jpg)

Spun fast, it opens by itself.

![The page for making your own: a hot cylinder of glass over a heap of green crushed glass, with a row of fourteen colours and the choices of grain and additions below it](media/yours.jpg)

Choosing the glass for your own bowl.

## Run it

Requirements: Node 22.18 or newer, and a browser with WebGPU (current Chrome or Edge, Safari 26 or later).

```sh
npm ci              # Daedala comes from GitHub, at the commit in package.json
npm run dev         # http://127.0.0.1:4461
npm run build       # the page, a static site in web/dist
npm test            # the checks that need no graphics card
```

The recorded glass and the shop's light are kept in the repository. To make them again: `npm run make` (about 2.5 minutes), and
`npm run bake` (a few minutes on a GPU).

## Known limits

- It has been tried in Chrome and in WebKit, the engine inside Safari, on one Mac mini (M6). It has not been tried in Safari
  itself, on a real phone or on a slower laptop.
- The recording is of a perfectly round piece. What makes it look handmade is added on top.
- The solver can't follow glass that folds onto itself, so what your hands may do is kept to what came out whole in every trial.

## Credits

No outside models, textures or photographs are used. The glass's colours, glow and cooling come from published measurements,
listed in [CREDITS.md](CREDITS.md). The workshop is invented.

## Licence

MIT, copyright Metavert LLC: see [LICENSE](LICENSE).

Made with Daedala and Claude Code.
