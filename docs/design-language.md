# Design language — Direction A1

**Solder Mask &amp; Copper Blueprint.** The repository's visuals are drawn as a
fabricated board under solder mask: a dark green substrate, copper traces
coloured by layer, gold plating and silkscreen ink. This is a visual language,
not decoration — every shape should map to something the engine can model.

The two hand-authored assets, [`images/banner.svg`](images/banner.svg) and
[`images/icon.svg`](images/icon.svg), are the reference implementations. When the
language and an asset disagree, fix the asset; this document is the standard.

## Palette

| Token | Hex | Role |
|---|---|---|
| `substrate-deep` | `#09130f` | Banner and icon background, outside the glow |
| `substrate` | `#173127` | Radial glow at the centre of a dark surface |
| `silk` | `#3f8f63` | Silkscreen rule, secondary borders |
| `silk-bright` | `#6cc092` | Eyebrow text and the brightest silkscreen accent |
| `ink` | `#f7f1e3` | Wordmark and primary dark-surface text |
| `ink-muted` | `#d7ccb2` | Tagline and secondary dark-surface text |
| `copper-top` | `#d4684c` | Top-layer copper: the P loop, top-side routes |
| `copper-bottom` | `#4e8ec9` | Bottom-layer copper: the L trace, bottom-side routes |
| `gold` | `#d9b44a` | Plated vias, pads, optical fiducials |
| `drill` | `#0b1511` | Drilled hole through a gold pad |
| `board` | `#2b5540` | PCB render board fill (`theme: 'dark'`) |
| `grid-dot` | `#2c5543` | Background dot lattice, used at low opacity |
| `edge-rail` | `#244738` | Recessed board edge line |

Rules:

- Dark surfaces (`substrate-deep`/`substrate`) are for the banner and the icon.
  Prose pages stay on the host's own background; do not paint a dark panel
  behind Markdown text.
- Copper colours identify a layer, never a state. Red is not "error" and blue is
  not "info" anywhere in this language.
- Keep adjacent copper/silk pairs at a contrast that survives a 32 px raster.
  If a mark becomes ambiguous when shrunk, thicken the stroke or drop detail —
  do not add a contrasting outline.
- Gradients are limited to the radial substrate glow. No glossy highlights,
  drop shadows, bevels or noise.

## Typography and wordmark

- **Wordmark.** "PROTEAN" is a set of custom vector paths with 45° chamfered
  corners, not live text and not a downloaded font. Letters are uppercase,
  monoline, with a 5-unit chamfer at the banner's 1.18 scale. Use the paths in
  `banner.svg`; never re-set the wordmark in a system font.
- **Body and UI.** `Segoe UI, Inter, -apple-system, Helvetica, Arial, sans-serif`.
- **Technical text** (eyebrows, tick labels, commands):
  `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`.
- No web fonts and no external references in an SVG. Every `font-family` stack
  ends in a generic family so the file still renders offline.
- Eyebrow text is uppercase monospace with generous tracking (2.8 at banner
  scale, about 11.5 px). Do not typeset running prose below 12 px in either
  asset; text that must survive downscaling belongs in Markdown, not in the
  image.

## Dot lattice, rails and optical fiducials

- **Dot lattice.** A 20 px pitch in the banner and 8 px in the icon, dots at
  `r = 0.85` / `0.45`, `#2c5543` at 55% opacity. It reads as a 10-tick
  (0.1 in) PCB grid; it is texture and never a measurement.
- **Edge rails.** One 1 px `#244738` line inset from the top and bottom of the
  banner, with short copper and silkscreen stubs riding on it.
- **Optical fiducials.** A gold ring plus a solid gold centre, one per corner:
  `r = 6` with a `1.8` centre in the banner, `r = 4.5` with a `1.6` centre in
  the icon. They are registration marks for the composition, so do not scatter
  them through a diagram.
- **Tick marks.** Short vertical marks on the top rail at a 20 px pitch, 4–6 px
  tall, in a dimmed silkscreen green. They are a ruler motif, not a scale bar.

## Badges

Badges are claims, so they follow one house style:

```text
https://img.shields.io/badge/<label>-<message>-<messageColor>?style=flat-square&labelColor=09130f
```

- `style=flat-square` and `labelColor=09130f` are fixed.
- Use `3a3a3a` as the neutral message colour; reserve copper and gold for a
  badge that flags a version-critical fact.
- URL-encode spaces (`%20`) and hyphens in a version (`--`). Keep the set short:
  every badge must be true at the commit that displays it.
- No rounded badges, gradients, logos or badges that restate the heading.

## The P mark

[`images/icon.svg`](images/icon.svg) is a 128 × 128 tile (`rx = 18`) built from
the two copper layers:

- **Top copper** — a closed P loop, `#d4684c`, `stroke-width: 7.5`,
  `stroke-linejoin: miter`, with a 45° chamfered bowl
  (`M52 102 V26 H80 L90 36 V50 L80 60 H52`).
- **Bottom copper** — an L trace, `#4e8ec9`, `stroke-width: 3.2`, running
  `(38,48) → (38,96) → (52,96)`.
- **Vias** — `#d9b44a` at `r = 4.6` with a `1.7` drill hole, at the L's two ends,
  joining the layers.
- **Fiducials** — one gold ring per corner at `(16,16)`, `(112,16)`, `(16,112)`,
  `(112,112)`.

The file is capped at 3 KiB, contains no raster data and must stay legible when
rasterised at 32 px. Scale the whole drawing uniformly; never adjust one stroke
width on its own.

## Assets and their sources

| Asset | Source | In the npm package |
|---|---|---|
| `docs/images/banner.svg` | hand-authored | yes |
| `docs/images/icon.svg` | hand-authored | yes |
| `docs/images/showcase/*.svg` | generated by `npm run showcase` | **no** |
| `docs/images/proteus-majority.png` | screenshot of a real Proteus import | yes |

The npm `files` whitelist includes `docs/images/*.svg` and `docs/images/*.png`
but not subdirectories, so the `showcase/` folder is intentionally excluded.
`scripts/verify-pack.js` asserts both that the icon is present and that no
showcase image leaks into the tarball.

## Generated showcase images

The showcase images are engine output, not illustrations:

```sh
npm run build      # showcase imports from dist/
npm run showcase
```

- `examples/counter/design.json` → `counter-schematic.svg` (`renderSvg`) and
  `counter-pcb.svg` (`pcbFromDesign` at pitch 200 with a board fitted around the
  placed copper, `routeAllPcb` with vias, `renderPcbSvg` in the dark theme).
- `examples/decoder/design.json` → `decoder-schematic.svg` (`renderSvg`).

Generation is byte-for-byte deterministic: run the command twice and `git diff`
must be empty. The script fails hard unless the routed counter board passes the
design rule check with zero errors and the connectivity analysis reports zero
unrouted connections. If that assertion fails, fix the engine or the example —
never hand-edit a generated SVG.

Use the light theme for schematics so the drawing sits on a light documentation
page, and the dark theme for the PCB so it echoes the A1 substrate. Both themes
are part of the engine's public render options; do not post-process them.

## Technical honesty

- Show only what the engine actually does. There is no silkscreen, solder mask,
  panelisation or vendor land pattern, so no image may imply one.
- Label the provenance of every image: engine render, real Proteus import, or
  hand-authored brand asset. A screenshot is of a real run, not a mockup.
- Cropping is fine; retouching content is not. Do not add text, arrows or glow
  inside a generated SVG — captions belong in the surrounding Markdown.
- When a claim changes, regenerate the asset or remove it in the same commit.
  An image that no command can reproduce is a liability.
- Alt text states what is shown and how it was produced, for example
  "Counter schematic rendered by `renderSvg` from `examples/counter`".
