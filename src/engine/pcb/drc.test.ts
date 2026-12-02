import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  checkPcb,
  DEFAULT_PCB_RULES,
  PCB_RULE_CATALOG,
  type PcbDesign,
  type PcbPad,
  type PcbRules,
  type PcbTrack,
  type PcbVia,
} from './index.ts'
import type { Point } from '../geometry.ts'

const RULES: PcbRules = { minClearance: 8, minDrill: 12, minWidth: 6 }

function pcb(parts: Partial<PcbDesign> = {}): PcbDesign {
  return {
    version: 1,
    board: { width: 1000, height: 800 },
    footprints: [],
    tracks: [],
    vias: [],
    ...parts,
  }
}

function track(
  id: string,
  a: Point,
  b: Point,
  width = 10,
  layer: 'top' | 'bottom' = 'top',
  net?: string,
): PcbTrack {
  return { id, layer, a, b, width, ...(net === undefined ? {} : { net }) }
}

function via(at: Point, drill = 20, pad = 30): PcbVia {
  return { at, drill, pad, from: 'top', to: 'bottom' }
}

function pad(
  id: string,
  at: Point,
  size: { w: number; h: number },
  layer: 'top' | 'bottom' = 'top',
  shape: 'rect' | 'circle' = 'rect',
  net?: string,
): PcbPad {
  return { id, at, size, layer, shape, ...(net === undefined ? {} : { net }) }
}

function findings(
  result: { issues: Array<{ rule: string }> },
  rule: string,
): Array<{ rule: string }> {
  return result.issues.filter((issue) => issue.rule === rule)
}

test('a track between two vias passes', () => {
  const design = pcb({
    tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
    vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
  })
  const result = checkPcb(design, RULES)
  assert.deepEqual(result.issues, [])
  assert.equal(result.ok, true)
})

test('clearance exactly at the limit passes, one tick less fails', () => {
  const at = (y: number): PcbDesign =>
    pcb({
      tracks: [
        track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }),
        track('T2', { x: 100, y }, { x: 400, y }),
      ],
      vias: [
        via({ x: 100, y: 100 }),
        via({ x: 400, y: 100 }),
        via({ x: 100, y }),
        via({ x: 400, y }),
      ],
    })
  // Centrelines 18 apart, half widths 5 + 5 -> copper gap 8 == minClearance.
  const exact = checkPcb(at(118), RULES)
  assert.equal(findings(exact, 'track-clearance').length, 0)
  assert.equal(findings(exact, 'track-short').length, 0)
  // Centrelines 17 apart -> copper gap 7, below the limit.
  const tight = checkPcb(at(117), RULES)
  assert.equal(findings(tight, 'track-clearance').length, 1)
  assert.equal(findings(tight, 'track-short').length, 0)
})

test('copper that touches on one layer is a short', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }),
      track('T2', { x: 100, y: 110 }, { x: 400, y: 110 }),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 100, y: 110 }),
      via({ x: 400, y: 110 }),
    ],
  })
  // Centrelines 10 apart, half widths 5 + 5 -> the copper edges meet.
  const result = checkPcb(design, RULES)
  assert.equal(findings(result, 'track-short').length, 1)
  assert.equal(findings(result, 'track-clearance').length, 0)
})

test('tracks crossing on one layer are a short', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }),
      track('T2', { x: 250, y: 0 }, { x: 250, y: 200 }),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 250, y: 0 }),
      via({ x: 250, y: 200 }),
    ],
  })
  const result = checkPcb(design, RULES)
  assert.equal(findings(result, 'track-short').length, 1)
})

test('tracks on opposite layers neither clear nor short each other', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }),
      track('T2', { x: 250, y: 0 }, { x: 250, y: 200 }, 10, 'bottom'),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 250, y: 0 }),
      via({ x: 250, y: 200 }),
    ],
  })
  const result = checkPcb(design, RULES)
  assert.deepEqual(result.issues, [])
})

test('a shared endpoint is a route joint, not a short', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 300, y: 100 }),
      track('T2', { x: 300, y: 100 }, { x: 500, y: 100 }),
    ],
    vias: [via({ x: 100, y: 100 }), via({ x: 500, y: 100 })],
  })
  const result = checkPcb(design, RULES)
  assert.deepEqual(result.issues, [])
})

test('a track leaving the board outline is reported', () => {
  const outside = pcb({
    tracks: [track('T1', { x: 900, y: 100 }, { x: 1100, y: 100 })],
    vias: [via({ x: 900, y: 100 }), via({ x: 1100, y: 100 })],
  })
  const result = checkPcb(outside, RULES)
  assert.equal(findings(result, 'track-off-board').length, 1)
  assert.match(result.issues[0].message, /leaves the 1000 by 800 tick board/)

  // Ending exactly on the board edge is legal.
  const onEdge = pcb({
    tracks: [track('T1', { x: 900, y: 100 }, { x: 1000, y: 100 })],
    vias: [via({ x: 900, y: 100 }), via({ x: 1000, y: 100 })],
  })
  assert.equal(findings(checkPcb(onEdge, RULES), 'track-off-board').length, 0)
})

test('via drills below the minimum are reported, equal is allowed', () => {
  const exact = checkPcb(pcb({ vias: [via({ x: 100, y: 100 }, RULES.minDrill)] }), RULES)
  assert.equal(findings(exact, 'via-drill-too-small').length, 0)
  const small = checkPcb(pcb({ vias: [via({ x: 100, y: 100 }, RULES.minDrill - 1)] }), RULES)
  assert.equal(findings(small, 'via-drill-too-small').length, 1)
})

test('track widths below the minimum are reported, equal is allowed', () => {
  const design = (width: number): PcbDesign =>
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, width)],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
    })
  assert.equal(findings(checkPcb(design(RULES.minWidth), RULES), 'track-width-too-small').length, 0)
  assert.equal(
    findings(checkPcb(design(RULES.minWidth - 1), RULES), 'track-width-too-small').length,
    1,
  )
})

test('a track end connected to nothing dangles', () => {
  const loose = checkPcb(
    pcb({ tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })] }),
    RULES,
  )
  assert.equal(findings(loose, 'track-dangling').length, 2)
  assert.equal(loose.summary.warnings, 2)
  assert.equal(loose.ok, true)

  const half = checkPcb(
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 })],
    }),
    RULES,
  )
  assert.equal(findings(half, 'track-dangling').length, 1)

  const joined = checkPcb(
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 })],
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [pad('1', { x: 400, y: 100 }, { w: 30, h: 30 })],
        },
      ],
    }),
    RULES,
  )
  assert.equal(findings(joined, 'track-dangling').length, 0)
})

test('a track that ends inside its pad is a connection, not a clearance error', () => {
  const result = checkPcb(
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 })],
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [pad('1', { x: 400, y: 100 }, { w: 30, h: 30 })],
        },
      ],
    }),
    RULES,
  )
  assert.equal(findings(result, 'track-pad-clearance').length, 0)
  assert.equal(findings(result, 'track-dangling').length, 0)
})

test('rectangular pad clearance is exact edge to edge', () => {
  const RECT_RULES: PcbRules = { minClearance: 10, minDrill: 12, minWidth: 6 }
  const routeToPad = (padY: number): PcbDesign =>
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [pad('1', { x: 250, y: padY }, { w: 20, h: 20 })],
        },
      ],
    })
  // Pad top edge 115, track copper edge 105 -> exactly minClearance.
  assert.equal(
    findings(checkPcb(routeToPad(125), RECT_RULES), 'track-pad-clearance').length,
    0,
  )
  // Pad top edge 114 -> gap 9.
  const below = checkPcb(routeToPad(124), RECT_RULES)
  const issues = findings(below, 'track-pad-clearance')
  assert.equal(issues.length, 1)
  assert.equal(issues[0].ref, 'U1')
  assert.equal(issues[0].pad, '1')
  assert.equal(issues[0].track, 'T1')
})

test('circular pad clearance subtracts the copper radius', () => {
  const CIRCLE_RULES: PcbRules = { minClearance: 5, minDrill: 12, minWidth: 6 }
  const routeToPad = (padY: number): PcbDesign =>
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [pad('1', { x: 250, y: padY }, { w: 20, h: 20 }, 'top', 'circle')],
        },
      ],
    })
  // Centre 20 away, radius 10 -> nearest copper 10, track copper edge 5 away.
  assert.equal(
    findings(checkPcb(routeToPad(120), CIRCLE_RULES), 'track-pad-clearance').length,
    0,
  )
  assert.equal(
    findings(checkPcb(routeToPad(119), CIRCLE_RULES), 'track-pad-clearance').length,
    1,
  )
})

test('a structurally invalid document reports validation problems', () => {
  const result = checkPcb(
    { version: 2, board: {}, footprints: [], tracks: [], vias: [] } as unknown as PcbDesign,
    RULES,
  )
  assert.equal(result.ok, false)
  assert.ok(findings(result, 'invalid-pcb').length > 0)
})

test('summary counts the document', () => {
  const result = checkPcb(
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 })],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
      footprints: [
        { ref: 'U1', at: { x: 0, y: 0 }, pads: [pad('1', { x: 0, y: 0 }, { w: 10, h: 10 })] },
        { ref: 'U2', at: { x: 600, y: 100 }, pads: [] },
      ],
    }),
    RULES,
  )
  assert.deepEqual(result.summary, {
    errors: 0,
    warnings: 0,
    infos: 0,
    footprints: 2,
    pads: 1,
    tracks: 1,
    vias: 2,
  })
})

test('default rules apply when no limits are given', () => {
  assert.deepEqual(DEFAULT_PCB_RULES, { minClearance: 2, minDrill: 3, minWidth: 2 })
  const route = (width: number): PcbDesign =>
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, width)],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
    })
  assert.equal(
    findings(checkPcb(route(DEFAULT_PCB_RULES.minWidth - 1)), 'track-width-too-small').length,
    1,
  )
  assert.equal(
    findings(checkPcb(route(DEFAULT_PCB_RULES.minWidth)), 'track-width-too-small').length,
    0,
  )

  // Two 2-tick tracks: a 4-tick centreline distance leaves exactly the 2-tick
  // default copper clearance.
  const parallel = (y: number): PcbDesign =>
    pcb({
      tracks: [
        track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 2),
        track('T2', { x: 100, y }, { x: 400, y }, 2),
      ],
      vias: [
        via({ x: 100, y: 100 }),
        via({ x: 400, y: 100 }),
        via({ x: 100, y }),
        via({ x: 400, y }),
      ],
    })
  assert.equal(findings(checkPcb(parallel(104)), 'track-clearance').length, 0)
  assert.equal(findings(checkPcb(parallel(103)), 'track-clearance').length, 1)
})

test('every reported rule is documented in the catalogue', () => {
  const known = new Set(PCB_RULE_CATALOG.map((entry) => entry.rule))
  const messy = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 4),
      track('T2', { x: 100, y: 110 }, { x: 400, y: 110 }),
      track('T3', { x: 250, y: 0 }, { x: 250, y: 200 }),
      track('T4', { x: 900, y: 300 }, { x: 1200, y: 300 }),
    ],
    vias: [via({ x: 100, y: 100 }, 10)],
    footprints: [
      { ref: 'U1', at: { x: 0, y: 0 }, pads: [pad('1', { x: 250, y: 130 }, { w: 10, h: 10 })] },
    ],
  })
  const result = checkPcb(messy, { minClearance: 12, minDrill: 12, minWidth: 6 })
  assert.ok(result.issues.length > 0)
  for (const issue of result.issues) {
    assert.ok(known.has(issue.rule), `undocumented rule ${issue.rule}`)
  }
  for (const entry of PCB_RULE_CATALOG) {
    if (entry.rule === 'invalid-pcb') continue
    assert.ok(
      findings(result, entry.rule).length > 0,
      `expected the messy board to trigger ${entry.rule}`,
    )
  }
})

test('same-net tracks may touch on one layer', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT'),
      track('T2', { x: 100, y: 110 }, { x: 400, y: 110 }, 10, 'top', 'OUT'),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 100, y: 110 }),
      via({ x: 400, y: 110 }),
    ],
  })
  const result = checkPcb(design, RULES)
  assert.equal(findings(result, 'track-short').length, 0)
  assert.equal(findings(result, 'track-clearance').length, 0)
  assert.deepEqual(result.issues, [])
})

test('different-net tracks touching is still a short', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT'),
      track('T2', { x: 100, y: 110 }, { x: 400, y: 110 }, 10, 'top', 'GND'),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 100, y: 110 }),
      via({ x: 400, y: 110 }),
    ],
  })
  const result = checkPcb(design, RULES)
  assert.equal(findings(result, 'track-short').length, 1)
})

test('same-net tracks may run closer than the clearance limit', () => {
  const design = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT'),
      track('T2', { x: 100, y: 117 }, { x: 400, y: 117 }, 10, 'top', 'OUT'),
    ],
    vias: [
      via({ x: 100, y: 100 }),
      via({ x: 400, y: 100 }),
      via({ x: 100, y: 117 }),
      via({ x: 400, y: 117 }),
    ],
  })
  // Copper gap is 7 ticks, below the 8 tick minimum, but both nets are known
  // and equal, so the pair is exempt.
  const result = checkPcb(design, RULES)
  assert.equal(findings(result, 'track-clearance').length, 0)
  assert.equal(findings(result, 'track-short').length, 0)
  assert.deepEqual(result.issues, [])
})

test('a track with an unknown net is not exempted by a same-net partner', () => {
  const vias = [
    via({ x: 100, y: 100 }),
    via({ x: 400, y: 100 }),
    via({ x: 100, y: 110 }),
    via({ x: 400, y: 110 }),
  ]
  const touching = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT'),
      track('T2', { x: 100, y: 110 }, { x: 400, y: 110 }, 10, 'top'),
    ],
    vias,
  })
  assert.equal(findings(checkPcb(touching, RULES), 'track-short').length, 1)

  const nearVias = [
    via({ x: 100, y: 100 }),
    via({ x: 400, y: 100 }),
    via({ x: 100, y: 117 }),
    via({ x: 400, y: 117 }),
  ]
  const near = pcb({
    tracks: [
      track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT'),
      track('T2', { x: 100, y: 117 }, { x: 400, y: 117 }, 10, 'top'),
    ],
    vias: nearVias,
  })
  assert.equal(findings(checkPcb(near, RULES), 'track-clearance').length, 1)
})

test('a track may run close to a pad on its own net', () => {
  const RECT_RULES: PcbRules = { minClearance: 10, minDrill: 12, minWidth: 6 }
  const routed = (padNet?: string): PcbDesign =>
    pcb({
      tracks: [track('T1', { x: 100, y: 100 }, { x: 400, y: 100 }, 10, 'top', 'OUT')],
      vias: [via({ x: 100, y: 100 }), via({ x: 400, y: 100 })],
      footprints: [
        {
          ref: 'U1',
          at: { x: 0, y: 0 },
          pads: [pad('1', { x: 250, y: 124 }, { w: 20, h: 20 }, 'top', 'rect', padNet)],
        },
      ],
    })
  // Pad top edge 114, track copper edge 105: a 9 tick gap normally fails.
  assert.deepEqual(checkPcb(routed('OUT'), RECT_RULES).issues, [])
  // A different or unknown pad net keeps the conservative clearance check.
  assert.equal(findings(checkPcb(routed('GND'), RECT_RULES), 'track-pad-clearance').length, 1)
  assert.equal(findings(checkPcb(routed(), RECT_RULES), 'track-pad-clearance').length, 1)
})
