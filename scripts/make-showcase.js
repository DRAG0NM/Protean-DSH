#!/usr/bin/env node
/**
 * Regenerate the rendered showcase images from the checked-in examples.
 *
 * The README shows what the engine draws, so those drawings are engine output
 * rather than illustrations: this script imports the built engine, renders the
 * `counter` and `decoder` examples and writes the SVG files under
 * `docs/images/showcase/`. Generation is deterministic, so a diff after running
 * it always means a real change in the engine or the example.
 *
 * The counter board is imported, routed and checked first. A non-zero error
 * count or a single unrouted connection aborts the run instead of checking in
 * a pretty but broken board. Never hand-edit a generated SVG; fix the engine
 * or the example and regenerate.
 *
 * Run `npm run build` first; this script imports from `dist`.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import {
  analyzePcbConnectivity,
  checkPcb,
  listPads,
  parseDesign,
  pcbFromDesign,
  renderPcbSvg,
  renderSvg,
  routeAllPcb,
} from '../dist/engine/index.js'

const OUT = 'docs/images/showcase'

/** Footprint spacing used by the showcase board, in ticks. */
const PITCH = 200

async function loadDesign(name) {
  return parseDesign(await readFile(`examples/${name}/design.json`, 'utf8'))
}

async function writeSvg(name, svg) {
  await writeFile(`${OUT}/${name}`, svg, 'utf8')
  process.stdout.write(`wrote ${OUT}/${name} (${Buffer.byteLength(svg)} bytes)\n`)
}

/**
 * Size a board around the placed copper.
 *
 * `pcbFromDesign` never returns a board smaller than the default 10 x 8 inch
 * sheet, which leaves a two-package design sitting in an empty field. The
 * import uses `pitch` as its placement margin too, so the same margin around
 * the copper gives a board that frames the routed design without editing the
 * rendered SVG afterwards.
 */
function boardAroundCopper(pcb, margin) {
  let width = 0
  let height = 0
  for (const pad of listPads(pcb)) {
    width = Math.max(width, pad.at.x + pad.size.w / 2)
    height = Math.max(height, pad.at.y + pad.size.h / 2)
  }
  const round = (value) => Math.ceil(value / 10) * 10
  return { width: round(width + margin), height: round(height + margin) }
}

async function main() {
  await mkdir(OUT, { recursive: true })

  const counter = await loadDesign('counter')
  await writeSvg('counter-schematic.svg', renderSvg(counter))

  const placement = pcbFromDesign(counter, { pitch: PITCH })
  const board = boardAroundCopper(placement.pcb, PITCH)
  const imported = pcbFromDesign(counter, { pitch: PITCH, board })
  const routed = routeAllPcb(imported.pcb, { allowVias: true })
  const check = checkPcb(routed.pcb)
  const connectivity = analyzePcbConnectivity(routed.pcb)
  if (check.summary.errors !== 0) {
    throw new Error(`counter PCB: ${check.summary.errors} design rule error(s)`)
  }
  if (connectivity.unroutedCount !== 0) {
    throw new Error(`counter PCB: ${connectivity.unroutedCount} unrouted connection(s)`)
  }
  await writeSvg('counter-pcb.svg', renderPcbSvg(routed.pcb, { theme: 'dark' }))
  process.stdout.write(
    `counter PCB: ${routed.pcb.footprints.length} footprints, ${routed.pcb.tracks.length} tracks, ` +
      `${routed.pcb.vias.length} vias, 0 DRC errors, 0 unrouted\n`,
  )

  const decoder = await loadDesign('decoder')
  await writeSvg('decoder-schematic.svg', renderSvg(decoder))
}

try {
  await main()
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
