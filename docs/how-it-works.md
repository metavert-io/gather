# How Gather works

The short version is in the [README](../README.md).

## What is worked out, and what is staged

"Worked out" follows from a calculation. "Staged" was chosen by eye, beside photographs and films of real shops. In the code a chosen value is marked
"(chosen)".

### Worked out

- **The glass.** One unbroken run from the gather to the finished bowl: a thick liquid that stiffens as it cools, with its weight, surface tension, the
  air blown in, the turning, and whatever touches it. The twist winds the pattern because the glass is wound, and the spin opens the bowl because the glass is flung
  out. On a finer mesh the bowl comes out the same: 24 cm wide and 11 high to a tenth of a millimetre, its pattern wound as far to a fifth of a degree. On the mesh a visitor's bowl is worked out on, half as
  fine as the film's, it has the same size to a millimetre, and is wound as far to 4 degrees.
- **The heat.** What the glass loses by glowing, to the air and to cold steel, and what it takes up in the fire, all through its thickness. The page shows the heat of
  its hottest tenth.
- **The colour.** Every chip melts as fast as its size and the glass under it allow, and goes where the glass goes. What a glass lets through and how it glows
  come from one measured absorption spectrum. That is why blue glass glows orange in the fire, and why the blue comes back as it cools.
- **Two colours.** Where they meet, light passes through as much of each as lies there. How they wind into each other follows from your twist.
- **Metal.** Copper and gold have their measured colours, and hot gold glows as it was measured to. Leaf can't stretch, so it tears as the glass grows, and covers less and less of it.
- **The light in the glass.** Every pixel follows light through both walls. The stripes glow by the light in the wall round them. The bowl throws its own pattern of light on the table,
  colours included.
- **The stone.** It mirrors the window, the furnace and the bowl as a honed stone does: more the lower one looks, and softer the farther away they are.
- **The kiln.** 482 °C for four hours, down 15 °C an hour to 427 °C, then faster, and opened cold. Glass this thick would crack on a cold table: in the
  simulation, one part of it would soon be some 145 °C hotter than another. How the bowl comes down in there is worked out too: with its weight in its foot it rolls upright by itself, and
  leans on the paddle that lets it down.

### Staged

- **The shop, the cameras and the tools' paths.** The furnace door stands open all evening, since the fire is what lights the room. For the night it is shut, and the line of fire round it is
  drawn, not worked out.
- **Before the recording begins:** the bare pipe going into the melt, and the glass winding on.
- **What the recording can't hold.** It is of a perfectly round piece. So the sag, the trembling, the slightly uneven wall, the heat that is patchy round the skin, the thread that
  runs back into the pot, the pinched tip and how it closes, the crease of the jacks, the crack at the neck, and the water and steam are all added.
- **The chips, the rods and the leaf until they lie in the glass:** their shapes, in what rhythm the rods are laid out, how fast they soften, sink in and round off, how hot white glass turns half clear, how far light gets into a heap of crushed glass, and how
  leaf creases and cracks.
- **How strong each colour is,** where two of them meet, how they reach into each other, and which second glass is offered first. The measured spectra are 5 to 30 % off, by the glass.
- **Time.** Just under half of the film runs at life's speed. The rest is sped up, or slowed for the spin, and the page says by how much. The twist never goes faster than 49 turns
  a minute, for past that a screen shows stripes running backwards.
- **Light and film.** The fire is far brighter than a picture can hold, and is held back. The stone is seen as through a
  photographer's polarising filter, which takes away about half of the window's pale veil, and the sun itself is left out of what it mirrors: seen through the bowl's thick foot, it would drown the net of light. Lamps go up and down between shots, colours are drawn up to a tenth stronger, a third
  window lights the finished bowl, and the morning sun stays golden longer than it would. Copper and gold glitter by the sun and by a ring of seven small lamps that nothing else in the picture shows.
- **What stands outside the window:** a blue evening in the film, a sunset behind yellow, orange, red, amber and cranberry glass, which a blue sky turns brown, and in the morning roofs, trees and a pale sky. Its picture in the glass is
  drawn sharper than the camera would show it.
- **The ending.** The door, the rod and the paddle move by themselves, and how the paddle is led, and how a hand would give under the bowl, is chosen. In the morning the bowl leaves the kiln by itself. The kiln stands where the first sun falls in, and a heavy brick one would take some hours longer over the last hundred
  degrees. The walk from there to the table is left out.
- **In your own turn:** the glass waits for you without cooling, a thick piece is given longer to cool before the second rod, and some of the film's steps are left out. No two
  bowls are strewn alike. A piece that has more colour on one side is turned so that this side faces you. A brighter, creamier lamp hangs over the table while you choose.
- **A bowl that was sent to you** is first shown as a quick reckoning on a mesh half as fine has it, a few millimetres off, until the true one is done some ten seconds later. Its making is played without its maker's pauses.

### Known limits

- A mesh of squares can't follow glass that folds onto itself. What your hands may do is kept to what came out whole in every trial.
- On a high-density laptop screen this Mac draws the glass at about 40 % of full size each way while it moves, and whole as soon as it stands still.
- Slower machines were only imitated. With a graphics card three times slower than this Mac's, the film on such a screen came to 30 to 60 pictures a second at 28 % of full size each way, and
  a visitor's whole turn worked without waiting for its sums.

## Where things are

| | |
|---|---|
| `making/` | The recipe: every stage, how long, how hot, with which tool. `yours.js` holds the rules for a visitor's hand, `letter.js` the letters of a link |
| `web/src/film.js` | The film: which shot, from where, in what light, with what words |
| `web/src/yours.js`, `yours-ui.js`, `offers.js` | A visitor's turn, its buttons, and what can be chosen |
| `web/src/bench.js`, `bench.worker.js` | The solver at work beside the page |
| `web/src/` | The page. `making` puts a shot together, `stage` is the camera, `pace` finds how finely each shot can be drawn in time. `shop`, `fire`, `pot` and `kiln` are the places; `piece` and `ends` the glass; `colour`, `layer`, `leaves` and `canes` what is put on it; `standing` and `sunned` the finished bowl and its light, `mirror` the bowl upside down in its stone |
| `scenes/`, `bake.mjs` | The shop, and the light in it, worked out beforehand by path tracing |
| `scripts/` | What records, bakes and photographs. `film.mjs` draws the film as a clip or a sheet of moments |
| `web/bowl.html` | An earlier study: one bowl, cooling, with nothing simulated |
