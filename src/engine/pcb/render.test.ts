import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createPcb, renderPcbSvg, type PcbDesign } from './index.ts'

function board(parts: Partial<PcbDesign> = {}): PcbDesign {
  return {
    version: 1,
    board: { width: 600, height: 400 },
    footprints: [],
    tracks: [],
    vias: [],
    ...parts,
  }
}

const design: PcbDesign = board({
  footprints: [
    {
      ref: 'U1',
      at: { x: 100, y: 100 },
      pads: [
        { id: '1', at: { x: 0, y: 0 }, size: { w: 40, h: 20 }, layer: 'top', shape: 'rect' },
        { id: '2', at: { x: 200, y: 0 }, size: { w: 16, h: 16 }, layer: 'bottom', shape: 'circle' },
      ],
    },
  ],
  tracks: [
    { id: 'T1', layer: 'top', a: { x: 100, y: 100 }, b: { x: 400, y: 100 }, width: 10 },
    { id: 'T2', layer: 'bottom', a: { x: 100, y: 250 }, b: { x: 400, y: 250 }, width: 8 },
  ],
  vias: [{ at: { x: 400, y: 100 }, drill: 16, pad: 28, from: 'top', to: 'bottom' }],
})

test('the drawing is a standalone svg document', () => {
  const svg = renderPcbSvg(design)
  assert.ok(svg.startsWith('<svg'))
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'))
  assert.ok(svg.includes('viewBox="0 0 '))
  assert.ok(svg.includes('role="img"'))
  assert.ok(svg.includes('<title>'))
  assert.ok(svg.trimEnd().endsWith('</svg>'))
  assert.ok(!svg.includes('NaN'))
  assert.ok(!svg.includes('undefined'))
})

test('both copper layers, pads and vias are drawn', () => {
  const svg = renderPcbSvg(design)
  assert.ok(svg.includes('data-layer="top"'))
  assert.ok(svg.includes('data-layer="bottom"'))
  assert.ok(svg.includes('class="track"'))
  assert.ok(svg.includes('class="pad"'))
  assert.ok(svg.includes('class="via"'))
  assert.ok(svg.includes('class="via-drill"'))
  assert.ok(svg.includes('class="silk"'))
  assert.ok(svg.includes('>U1<'))
})

test('rect and circle pads use their own svg shapes', () => {
  const svg = renderPcbSvg(design)
  assert.ok(svg.includes('<rect class="pad"'))
  assert.ok(svg.includes('<circle class="pad"'))
})

test('the theme changes the drawing', () => {
  const light = renderPcbSvg(design, { theme: 'light' })
  const dark = renderPcbSvg(design, { theme: 'dark' })
  assert.notEqual(light, dark)
})

test('an empty board still renders', () => {
  const svg = renderPcbSvg(createPcb({ board: { width: 400, height: 300 } }))
  assert.ok(svg.startsWith('<svg'))
  assert.ok(svg.includes('class="board"'))
  assert.ok(!svg.includes('NaN'))
  assert.ok(!svg.includes('undefined'))
})

test('padding and labels are options', () => {
  const tight = renderPcbSvg(design, { padding: 10 })
  const loose = renderPcbSvg(design, { padding: 120 })
  assert.notEqual(tight, loose)
  const unlabelled = renderPcbSvg(design, { showLabels: false })
  assert.ok(!unlabelled.includes('class="silk"'))
})

test('reference text is xml escaped', () => {
  const svg = renderPcbSvg(
    board({ footprints: [{ ref: 'U<1>', at: { x: 100, y: 100 }, pads: [] }] }),
  )
  assert.ok(svg.includes('U&lt;1&gt;'))
  assert.ok(!svg.includes('U<1>'))
})

test('drawing order does not depend on document array order', () => {
  const reordered = structuredClone(design)
  reordered.tracks.reverse()
  reordered.footprints.reverse()
  const only = reordered.footprints[0]
  if (only) only.pads.reverse()
  reordered.vias.reverse()
  assert.equal(renderPcbSvg(design), renderPcbSvg(reordered))
})

test('a through-hole pad has copper on both layers and a drilled hole on top', () => {
  const through = board({
    footprints: [
      {
        ref: 'J1',
        at: { x: 100, y: 100 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: 0 },
            size: { w: 20, h: 20 },
            layer: 'top',
            shape: 'rect',
            throughHole: true,
            drill: 10,
          },
        ],
      },
    ],
  })
  const svg = renderPcbSvg(through)
  // The same pad is drawn once per layer...
  const pads = svg.match(/<rect class="pad"[^>]*data-pad="1"/g) ?? []
  assert.equal(pads.length, 2)
  assert.match(svg, /<g class="bottom-pads"[^>]*data-layer="bottom">[\s\S]*?data-pad="1"/)
  assert.match(svg, /<g class="top-pads"[^>]*data-layer="top">[\s\S]*?data-pad="1"/)
  // ...and the drill is a background-coloured circle above the top copper.
  assert.match(svg, /<circle class="pad-drill"[^>]*cx="100" cy="100" r="5" fill="#fbfaf6"/)
  const drillAt = svg.indexOf('class="pad-drill"')
  const topPadsAt = svg.indexOf('class="top-pads"')
  assert.ok(drillAt > topPadsAt, 'the drill must be drawn after the top pads')

  // A through hole with no declared drill is copper only; the old surface-
  // mount rendering keeps its exact output with no drill at all.
  const noDrill = structuredClone(through)
  delete noDrill.footprints[0]?.pads[0]?.drill
  assert.ok(!renderPcbSvg(noDrill).includes('pad-drill'))
  assert.ok(!renderPcbSvg(design).includes('pad-drill'))
})
