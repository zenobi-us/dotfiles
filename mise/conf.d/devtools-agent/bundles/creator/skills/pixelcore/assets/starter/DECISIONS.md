# Decisions

One page, written before any code: the frame spec of SKILL.md, with numbers. Every later argument is settled here.
Replace each line; delete what does not apply. Keep the user's own brief in its own file: this page is your reading
of it. Places are shares of the frame, sizes shares of its shorter side (or px with the frame they are for).

- **Deliverable:** first the kind, ONE word (still, loop, film, game, character, ui; a poster is a still, a sheet is
  a character): the scripts read it. Then: format (game, still, poster, loop, film, UI screen, character), length,
  files to hand over.
- **Budget:** the user's, or 45 min (still, UI screen) / 90 min (loop, film, small game); first working version by
  ~35–45 %, look rounds until 80 % (process.md §1).
- **Frame:** W×H and why (the smallest thing that must read: its px and its share of the shorter side); output
  scale; the camera (locked or scrolling, its path) and the view.
- **Opening view:** a game, or any scene larger than the frame: what the first view holds (the hero and every
  subject the brief names) and the plan's `start`. Delete for a one-frame scene.
- **Input:** what the user brought (words, a picture, a sketch, a screenshot, nothing), what each is the authority
  for, what is dropped as accident. The subject in one sentence.
- **Planes:** per plane: what is on it, its value range, haze share and detail; which plane holds the darkest dark
  and which the lightest light.
- **Shapes:** the 6–20 masses as boxes or outlines in shares of the frame; the edge treatment; which ones recur
  (those become recipes).
- **Forms:** per mass: flat, plane (pitch, yaw, horizon), round or relief; ridged or faceted on top.
- **Materials:** per mass: its ramp; its repeating unit, the unit's size as a share of the shorter side and its
  direction; how it answers light (receive, gloss, translucent, reflective, unlit); what it casts.
- **Light:** where the key light comes from (azimuth, elevation, behind the scene or not, colour); fill near and far;
  each lamp and what it lands on; air; reflections; contact shade. What glows, what is dark.
- **Motion:** a still: none (write `none: still`). Otherwise what moves, loop length or tick rules: per plane at
  least one mover, as thing → operator → driver → period and amplitude; actors entering and leaving.
- **Palette:** the ramps (dark → light) and where each is used, the mixed ramps the light needs, the count (≤ 256),
  the accent colour and how rare it is.
- **Sound:** synth placeholders or files; what plays when.
- **Anchor:** `none`, a gallery name (`round.mjs --anchors`) or the path of an image, and nothing else first. With
  `none` a look round judges the frame against this page and the plan. The user's picture, or the plan made from it
  or from the brief (`refkit.mjs plan`), is the target; name a second image only for the one property you need from
  it, box-resized to the internal size.
- **A character or a model sheet** has these four lines in place of Planes to Light (delete them otherwise):
  **Views:** which views, in order, and what each must show (front: both eyes, both legs, the feet; back: no face).
  **Cells:** columns × rows, the figure's height in px, what each row holds.
  **Parts:** the body plan and each part: its size against one unit, its ramp, what lies in front of what.
  **Loops:** each cycle: its length in frames, the strides or beats in it, what moves by how many px.
- **Regions to check:** 3–8 named regions of the frame and what each must read as (its material, its edge direction,
  its shade share).
- **Out of scope:** what this build will not do or copy.
