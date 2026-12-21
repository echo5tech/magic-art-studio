# Magic Art Studio: next-level product roadmap

Reviewed September 14, 2026. Proposed work based on the current source and the owner's feedback that ages 4–5 already love the app. Priorities are product hypotheses to validate with children; this review did not include a new child playtest.

## Product direction

**A little art studio where children can make something surprising, change their minds, and come back to their creation tomorrow.**

Keep the warm paper, sage and lavender, illustrated tools, generous space, and immediate drawing feedback. Express the Apple/Material direction through clear hierarchy, consistent touch feedback, and calm surfaces. Keep the seven main tools stable. New abilities belong beside the object being used, inside an existing tool, or in My art.

Core interactions must work with one finger and without reading. Use icons with short labels, visible selected states, and forgiving hit areas. Aim for at least 48 CSS pixels for frequent controls, with more space around destructive actions. Multi-touch and advanced controls remain optional. Preserve a quiet path with independent music, effects, narration, and reduced-motion settings.

## Current strengths and gaps

The app already has brushes, stickers, shapes, fill, coloring pages, mirror drawing, prompts, undo/redo, local autosave, a gallery, and offline web support. Improve these foundations before expanding the toolbox.

| Current behavior | Opportunity | Source |
|---|---|---|
| Stamps and shapes become canvas pixels immediately. | Move and resize them after placement. | `js/tools/stamp.js`, `js/tools/shape.js` |
| Gallery and recovery records contain flattened images; manual saves add records. | Preserve editable projects and continue the same picture. | `js/gallery.js`, `js/app.js` |
| Coloring outlines are painted into the working canvas. | Protect outlines and offer boundary assistance. | `js/templates.js`, template selection in `js/app.js` |
| Mix a color now opens the device chooser correctly. | Add visual paint mixing for Little Artist mode. | `openColorPicker()` in `js/app.js` |
| Drawing ideas are short text prompts. | Add illustrated invitations and optional narration. | `js/app.js` |
| Sticker artwork uses system emoji. | Introduce original illustrations consistent across platforms. | `js/tools/stamp.js`, `js/stickers.js` |

## Priorities

Effort is relative: M is a contained feature; L changes rendering, persistence, or multiple interactions. These are sequencing estimates, not delivery dates.

| Order | Feature | Child experience | Placement | Effort |
|---|---|---|---|---|
| 1 | Editable art book | “My picture is still here, and I can keep changing it.” Retain layers and future movable objects. | My art; automatic saving | L |
| 2 | Movable stickers and shapes | “That dinosaur goes over here!” Tap, drag, and resize with a large handle. | Existing Stickers/Shapes tools | L |
| 3 | Gentle coloring help | “I can paint the whole wing!” Crisp outlines and optional strokes confined to their starting region. | Coloring pages | L |
| 4 | Playful paint mixing | “Blue and yellow made green!” Two paint blobs swirl into a usable color. | Mix a color | M |
| 5 | Picture-led creative invitations | An illustrated card invites “Give this creature a home,” with optional tap-to-hear narration. | Existing ideas/page browser | M |
| 6 | Original scene kits | Garden, ocean, space, and make-a-creature pieces combine into personal worlds. | Existing sticker/page browsers | M plus art production |
| 7 | Local family art books | Avatar-based books for siblings, parent backup, and recovery of deleted pictures. | My art and Grown-ups | M–L |
| Later | Bring it to life | Tap Play to make a butterfly flutter or a star twinkle; the drawing stays editable. | Contextual object action | L |

### Editable art book

Give each project a stable ID, dimensions, versioned document data, thumbnail, and modification time. Save layer pixels and ordering, plus object properties and template references as those features arrive. Keep PNG as the sharing format. Children should not need to understand project files versus exported pictures.

Use committed local writes and bounded recovery snapshots. Retain archive-before-replace protection until the new flow provides equivalent safety. Keep the last good version on failed writes, with an adult export/recovery path when storage fills. A recoverable local deletion bin needs an explicit storage policy.

Migrate existing pictures as one raster layer, keeping the original record until migration commits. Previously flattened stickers cannot become individual objects again. Unlimited undo or history across restarts is outside the first increment.

**Acceptance:** create, close, reopen, edit, and save the same project without duplicate gallery entries or lost layer properties. Simulated storage failure, interrupted writes, and upgrading existing galleries preserve the last committed artwork.

### Movable stickers and shapes

While Stickers or Shapes is active, tapping a matching object selects it. Drag to move and use a large handle to resize. Tap empty paper to place the chosen item. Switching to a brush dismisses selection and returns to drawing. Prototype a second rotation handle only after move/resize works well in playtests.

Start with topmost-object selection and a small contextual duplicate/remove tray. Every placement, transform, and removal undoes in one step. Store objects separately from raster paint, with an explicit stacking order. Initially the eraser affects paint; selected objects use Remove. Make this distinction visible during testing so children are not surprised.

**Acceptance:** place, move, resize, undo, save, and reopen an object. Painting across one does not accidentally select it. Overlapping objects and Studio zoom behave predictably. New object operations and the existing pixel history work as one undo sequence.

### Gentle coloring help

Place outlines on a protected top layer and color beneath them. Offer an illustrated “stay inside” toggle on coloring pages and remember its setting. Free drawing stays unrestricted.

For assisted strokes, determine the region at pointer-down and clip that stroke to it. Fill uses template boundaries independently of already painted colors. Start with curated closed-region pages; test antialiased edges, narrow spaces, and gaps before extending assistance to imported pictures. A protected line layer alone does not implement boundary-aware fill.

**Acceptance:** brush, fill, eraser, undo, saving, and reopening preserve outlines. Turning assistance off restores free painting. No unexpected spill through a tested template's boundaries.

### Playful paint mixing

Little Artist gets two large color wells and one result puddle. Tap colors to add paint, watch an optional swirl, and tap the result to paint. Include Reset and a small row of recently mixed colors. A one-tap mixing action means stirring is never required.

Use a paint-like blending model with explicitly tested familiar combinations; naive RGB averaging will not produce the expected blue-plus-yellow result. Keep numeric channels and the existing system chooser in Studio. Present playful mixing without claiming exact pigment simulation.

**Acceptance:** predictable primary-color combinations, identical preview and painted color, reset/reuse, and a complete silent/reduced-motion interaction on both platforms.

### Invitations and scene kits

Show three or four illustrated choices at a time, with an optional speaker button and immediate access to blank paper. Package short narration locally without requesting microphone access. Use open invitations such as “What lives in this garden?” No grading or required correct result.

Start with one polished original scene kit. Include diverse people, skin tones, and families where relevant. Bundle essential content offline and record licenses for fonts, illustrations, and audio. Replace emoji gradually; store asset versions so old projects retain their intended appearance.

### Later: one signature delight

Prefer **Bring it to life** for a small set of objects: flutter, bob, or twinkle. It builds on movable objects and scene kits. Playback is child-triggered, has a clear Stop action, and honors reduced motion. Keep a still export available.

Creation replay is a separate option requiring a durable action log and deterministic rendering, including random brush effects. The pixel undo stack is not a replay recording. Choose one of these larger additions after the first store release.

## Build sequence

1. **Prove the foundation:** versioned local projects and one movable sticker from placement through reopening. At this stage, make a small native prototype and measure drawing, lifecycle recovery, and storage on real iPad and Android hardware. This is early feasibility work.
2. **Next child-facing release:** expand editing to shapes, add protected coloring, then paint mixing. Keep the seven-tool desk and observe children using each increment.
3. **First store release:** one cohesive scene kit and illustrated invitations; complete native offline startup, adult flows, export/backup, accessibility, migration, and family beta testing. Multi-profile books can follow unless shared-device playtests show they are essential.
4. **Expansion:** the signature animation feature and further content informed by voluntary use. Design parent-controlled cloud backup separately before implementation.

Recommend an ad-free first release with no required account. If monetization is wanted, explore a paid app or one parent-controlled full unlock; validate pricing separately. Defer public galleries, chat, cloud AI generation, streaks, and competitive scores, which add systems beyond the core creation experience.

## iOS and Android direction

Evaluate **Capacitor for both platforms**, keeping the drawing engine and bundling assets locally. Its runtime supports existing web projects and native integrations. This is an architectural recommendation, not proof that the current canvas meets device performance targets. [Capacitor documentation](https://capacitorjs.com/docs)

The proposed audience maps to Apple's **5 and under** Kids age band. Google also offers a 5-and-under group and emphasizes limited reliance on text for early readers. Final declarations must match the supported audience; the broader ages currently named in the app need a deliberate positioning decision. [Apple Kids guidance](https://developer.apple.com/kids/), [Google audience guidance](https://support.google.com/googleplay/android-developer/answer/9867159?hl=en)

Prioritize offline first launch, responsive finger drawing, tested stylus behavior, accidental-touch handling, background recovery, Android Back behavior, rotation, accessibility, and parent-controlled import/export. Review the present hold-to-open Grown-ups entry as part of the complete adult flow. See the refreshed [store packaging plan](../STORE_PACKAGING.md).

## How to decide whether it is better

Propose parent-supervised sessions with 8–12 children, including both 4- and 5-year-olds, different reading/motor abilities, and modest tablets. This is formative feedback, not statistical proof. Observe the current app first as a baseline; use observer notes rather than a child analytics SDK.

Ask children to make any picture, move a sticker, change color, undo, choose a coloring page, and return to their picture after closing the app. Record adult rescues, missed taps, accidental navigation, and features they revisit voluntarily.

Proposed goals: most children make a first mark within ten seconds of the desk appearing; core actions require no reading or gesture instruction; moving objects reduces restarts; reopening artwork is understandable. Lost committed artwork, accidental exits, inaccessible core controls, and persistent drawing lag on supported devices block release. Optimize for voluntary creative play rather than time-in-app.

**First implementation slice: editable projects plus movable stickers, with a small native feasibility build.**
