# Art

Six looping scenes and a logo, assembled and exported with the Aseprite MCP server. All of them show the ram from the Herdr logo. Size, timing and the idea of each status follow [orca-discord-rpc](https://github.com/meryzennn/orca-discord-rpc/tree/v0.7.0/assets).

The six status badges are copied from orca-discord-rpc unchanged. They show symbols only, no orca.

## Files

| Output | Canvas | Frames | Frame time | Export |
| --- | --- | --- | --- | --- |
| `assets/status/{working,thinking,waiting,ultracode,persistent}.gif` | 128x128 | 24 | 100 ms | 4x, 512x512 |
| `assets/status/idle.gif` | 128x128 | 24 | 150 ms | 4x, 512x512 |
| `assets/herdr-logo.gif` and `.png` | 128x128 | 24 | 100 ms | 4x, 512x512 |

Sources: `assets/source/status-<name>.aseprite` and `assets/source/herdr-logo.aseprite`. Each layer holds one part, so a part can be changed without redrawing the rest.

## Logo

The logo is the herdr.dev favicon as pixel art, framed a little wider so the whole head shows, with 9 px free at the nose. The body runs off the right and bottom edges, as in the official logo. The outline is traced from [the official SVG](https://github.com/herdrdev/herdr-app/blob/HEAD/assets/icons/herdr-ui-icon-clean.svg) (Apache-2.0).

- Two tones only: ink around `#303438` on a plain `#d9dad8` background. The horn has the same ink as the body, and the light cut line separates them. No curly wool, no bone-colored horn.
- Detail stays tone on tone, in six ink shades: horn rings, short fur strokes, a lit upper edge and a dark lower edge.
- Motion: a soft light walks along the horn, a breeze runs through the fur, the ram breathes by 1 px, and the dash of the eye blinks like a terminal cursor.
- Layers: `background`, `body`, `far horn`, `eye`, `horn`.

## Scenes

- The ram is the logo ram, a little smaller and lower, so the top of the canvas is free for the symbol. It faces left. The whole head shows; the body runs off the right and bottom edges.
- The background is one flat color, close to the color of the badge. The cut line around the horn and the eye have the background color, as in the logo.
- The eye acts: its dash blinks, turns into dots, or closes.
- Symbols have a 1 px dark outline and strong colors. The ram stays in ink shades, so the symbol stands out.
- Discord covers the bottom-right corner with the badge: a circle around (115, 115) with radius 18. Only the body is there.
- Everything must be readable at 60x60, the size of a small Discord card.

| Scene | Background | Ram and eye | Symbol |
| --- | --- | --- | --- |
| Working | `#c9e2d2` | Yellow hard hat, nods every 8 frames, dash blinks fast as if typing | Bubbles with `<`, `/`, `>` and `{}` rise from behind the back |
| Thinking | `#c5e2ee` | Breathes, dash becomes one, two, three dots | Thought cloud with three dots that light up in turn |
| Your turn | `#f1dfa9` | Two hops, dash blinks like a waiting prompt | Yellow sign with `!` that bounces and flashes |
| Idle | `#8f8cba` | Slow breathing, eye closed | `z` shapes float up, moon, twinkling stars |
| Ultracode | `#dfb4ea` | Rainbow outline that cycles, small shake, fast dash | Small rams run past with colored trails, energy rings |
| Persistent | `#bccff4` | Gallops every 8 frames, dash stays on | Infinity sign with a light running along it, speed lines |

No gradients, dithering, anti-aliasing or partial transparency. They shimmer when animated and make the GIF larger. A scene uses 11 to 23 colors.

## Seamless loop

Frame 24 plays right before frame 1. The step between them must look like every other step.

1. **Whole cycles only.** Every motion repeats after 24, 12, 8, 6, 4, 3 or 2 frames. No other period fits.
2. **Compute positions, do not eyeball them.** For frame `f` from 0 to 23 and `n` whole cycles: `offset = round(A * sin(2 * pi * n * f / 24))`.
3. **Frame 24 is not a copy of frame 1.** Sample `f / 24`, never `f / 23`. A copy makes the loop pause.
4. **Scrolling** moves a whole number of tile widths in 24 frames. The tile repeats without a visible edge.
5. **Rising or passing objects** use `phase = (f / 24 + i / count) mod 1` for object `i`. Each enters and leaves off canvas or behind the ram, or appears at 1 px size. With different symbols, object `i` keeps its own symbol.
6. **Random details** such as stars are placed once. Their twinkle follows rule 1.
7. **Blinks and other single events** start and end inside the loop, away from frames 1 and 24.
8. All frames in one file have the same duration.

## Changing a scene

1. Edit the layer in `assets/source/status-<name>.aseprite`, by hand or with the Aseprite MCP tools.
2. Run the checks below.
3. Export with `export_animation`, `scale: 4`, a `.gif` name and no background color.
4. Fix the header. Aseprite writes `GIF87a` on these files although they use `GIF89a` features. The first six bytes must be `GIF89a`; `npm test` checks this.

## Checks

| Check | Pass |
| --- | --- |
| `check_loop_continuity` on the whole sprite | `warning: false` and `duplicate_endpoints: false` |
| `check_loop_continuity` on each layer | `warning: false`, or the same step also happens inside the loop. The blinking `eye` layer of Working and Ultracode warns for that reason. |
| Contact sheet of frames | No popping, missing or cut-off parts |
| GIF file | `GIF89a`, 24 frames, loops forever, 300 KB or less |
| Discord desktop | Animates, readable, badge covers nothing important |

A whole-sprite check alone can hide a jump in a small part, which is why the layers are checked too.

## Publishing

Discord fetches the GIFs by link and caches them. `artBaseUrl` therefore names a release tag, such as `https://raw.githubusercontent.com/<owner>/<repo>/v0.1.0/assets`. When a GIF changes, publish a new tag and update the link in the same release.
