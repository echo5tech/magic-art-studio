# Garden scene kit: design

**Status: approved by the owner on 2026-12-30.** The art sample still needs its own approval (see Order of work). Covers item 6 of `docs/NEXT-LEVEL-ROADMAP.md`, first kit only.

## Intent
Give children a small set of matching garden pieces to build their own world from, and an open question to start with: "What lives in this garden?" There is no right answer and nothing to complete. The kit also sets the art style and the code pattern for later kits.

## What a child sees
1. On blank paper there is a fourth starter card, **Garden**, beside Free draw, Color and Idea.
2. Tapping it opens the sticker tray on the garden pieces. The paper stays blank.
3. They tap a piece, then tap the paper. They move, resize, copy and remove it as they do any sticker today, and draw with every other tool.
4. The same pieces are always in the sticker tray, on a **🌻 Garden** tab right after Originals.

```text
 Free draw    Color      Idea      Garden
 [ brush ] [ page ]  [ bulb ]  [ flower ]
```

"What lives in this garden?" also joins the drawing ideas with its own picture, so the existing speaker button can read it aloud. The Garden card gets no second speaker.

## The 16 pieces
"Scale" is the starting size compared with today's stickers, so a bee does not arrive as big as a tree.

| Group | Piece | Scale | Emoji fallback |
|---|---|---|---|
| Plants | Sunflower | 1.3 | 🌻 |
| | Tulips | 1 | 🌷 |
| | Berry bush | 1.3 | 🫐 |
| | Apple tree | 2 | 🌳 |
| Animals | Bee | 0.7 | 🐝 |
| | Ladybug | 0.7 | 🐞 |
| | Snail | 0.8 | 🐌 |
| | Caterpillar | 0.8 | 🐛 |
| | Robin | 0.8 | 🐦 |
| | Bunny | 1 | 🐰 |
| Places | Grassy hill | 2.5 | 🌿 |
| | Pond | 1.8 | 💧 |
| | Fence | 1.5 | 🪵 |
| People | Child with a watering can | 1.5 | 🧒 |
| | Child in a wheelchair with a flower basket | 1.5 | 🧒 |
| | Grandparent gardening | 1.5 | 🧓 |

The three people have different skin tones and hair.

## Art style
- Match the 12 Originals: 64-unit square, warm dark outline `#4A433B` about 2 units wide, rounded joins, flat color with one lighter highlight, simple friendly faces on animals and people.
- Each piece fills most of its square, because the whole square is the touch area.
- Readable at tray size, and never told apart by color alone.
- Drawn in code for this app. No outside artwork, so no licenses to record.

## Approaches
| Approach | Trade-off |
|---|---|
| **Garden stickers plus a starter card (recommended)** | Reuses placing, undo, saving and reopening as they are. Children make their own ground. |
| The same, plus a painted garden background | Prettier start, but it breaks existing tools (below) |
| Ready-made scene with fixed spots | Easiest to start, but closer to a puzzle than to making something |

**Why no painted background now**
- On the drawing layer, the eraser rubs white holes in the garden.
- On its own layer, Fill sees only the empty drawing layer and floods the whole paper, hiding the garden.
- Paper that follows the screen gains white margins when the device turns.

Fixing this means changing the eraser, Fill and paper code, for every picture. The grassy hill and pond stickers give a sense of place without that risk.

## How it is built
- **`js/stickers.js`:** a `garden` category after `originals`. Each piece is one list of parts (path or circle, fill, stroke). One small helper draws that list on the canvas and makes the tray's SVG from it, so the two cannot drift apart. The 12 Originals keep their code.
- **`js/tools/stamp.js`:** remembers the piece's scale and applies it when placing. Without a scale, nothing changes.
- **`js/app.js`:** shows the garden tab when the card asks for it, and adds the new idea.
- **`js/starter-cards.js`, `studio.css`:** the fourth card, and sizes for four cards on narrow phones.
- **Release details:** new `?v=` numbers for changed files in `index.html`, and the next `VERSION` in `sw.js`.

**Saved pictures:** no format change. Pieces are saved like Originals, by an ID starting `garden-`. An older app version shows the emoji instead. Once released, an ID is never renamed or removed, and its art is not redrawn into something different, because old pictures use it.

## Tests
| Check | Pass |
|---|---|
| Catalog | 16 pieces with unique IDs, names, fallbacks and valid scales; every one draws something and stays inside its square |
| Tray | Garden tab is second; 16 named buttons, at least 44 × 44 px, no sideways scrolling |
| Card | Opens the garden tray, leaves the paper blank and unsaved, works by keyboard |
| Placing | Correct starting size; move, resize, copy, remove, undo and redo work |
| Saving | A garden picture reopens pixel-identical; an unknown ID shows its emoji |
| Layout | Four cards fit in every existing safe-area size, including 320 px wide |
| Speed | Dragging one piece among 60 stays within the limit used by the existing performance test |
| Offline and upgrade | The kit works offline after an update from the previous version |
| Existing suite | `npm run check` passes with no test removed or loosened |

Automated tests cannot judge the art. The owner approves it by eye, on a phone and a tablet. Watching two or three children use the kit is the real test of the idea.

## Order of work
1. **Art sample:** sunflower, bunny and the child in a wheelchair, shown beside two Originals. **Stop for the owner's approval.**
2. The other 13 pieces, the tray tab and starting sizes.
3. The starter card and the new idea.
4. Full checks, then a pull request.

## Not included
A painted background, other kits, animation, recorded narration, sounds, replacing the emoji stickers, and changes to shapes.

## Must not happen
A changed or lost existing picture. A child needing to read to use the kit. Blank paper becoming harder to reach. Any network request.

## Rollback
Before release, revert the pull request. After release, hide the tab and card but keep the drawings in the code, so pictures that use them still look right.

## Assumptions
- It ships after version 1.0, unless the owner wants it in the first release.
- Garden is the first theme, as the roadmap lists it first.
