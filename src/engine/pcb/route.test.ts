import { test } from 'node:test'
import assert from 'node:assert/strict'

import { segmentDistance } from './geometry.ts'
import { serializePcb } from './document.ts'
import { checkPcb } from './drc.ts'
import { routeAllPcb, routePcbConnection } from './route.ts'
import type { PcbDesign, PcbFootprint } from './document.ts'
import type { Point } from '../geometry.ts'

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

function padAt(
  ref: string,
  at: Point,
  net: string | undefined,
  layer: 'top' | 'bottom' = 'top',
): PcbFootprint {
  return {
    ref,
    at,
    pads: [
      {
        id: '1',
        at: { x: 0, y: 0 },
        size: { w: 30, h: 30 },
        layer,
        shape: 'rect',
        ...(net === undefined ? {} : { net }),
      },
    ],
  }
}

function route(
  board: PcbDesign,
  options: Record<string, unknown> = {},
): ReturnType<typeof routePcbConnection> {
  return routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    options,
  )
}

const twoPads = (): PcbDesign =>
  pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT'), padAt('J2', { x: 400, y: 100 }, 'OUT')],
  })

test('a straight run produces one track carrying the net', () => {
  const board = twoPads()
  const before = serializePcb(board)
  const result = route(board)
  assert.equal(result.failed, false)
  assert.equal(result.tracks.length, 1)
  const track = result.tracks[0]
  assert.equal(track.id, 't1')
  assert.equal(track.layer, 'top')
  assert.equal(track.width, 2)
  assert.equal(track.net, 'OUT')
  assert.deepEqual(track.a, { x: 100, y: 100 })
  assert.deepEqual(track.b, { x: 400, y: 100 })
  assert.equal(result.pcb.tracks.length, 1)
  // The input document is untouched.
  assert.equal(serializePcb(board), before)
})

test('a different-net track is an obstacle', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
    ],
    tracks: [{ id: 'g1', layer: 'top', a: { x: 250, y: 0 }, b: { x: 250, y: 200 }, width: 10, net: 'GND' }],
  })
  const result = route(board, { width: 10, clearance: 5 })
  assert.equal(result.failed, false)
  assert.ok(result.tracks.length >= 3, 'expected a detour around the other net')
  for (const track of result.tracks) {
    // Required centreline distance: 5 + 5 + 5 = existing half width, clearance,
    // and the half width of the routed track.
    const distance = segmentDistance(track.a, track.b, { x: 250, y: 0 }, { x: 250, y: 200 })
    assert.ok(distance >= 15, `track passes ${distance} ticks from the obstacle`)
  }
})

test('a different-net pad is an obstacle', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
      padAt('J3', { x: 250, y: 100 }, 'GND'),
    ],
  })
  const result = route(board, { width: 10, clearance: 5 })
  assert.equal(result.failed, false)
  assert.ok(result.tracks.length >= 3, 'expected a detour around the other pad')
})

test('same-net copper is not an obstacle', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
      padAt('J3', { x: 250, y: 100 }, 'OUT'),
    ],
    tracks: [{ id: 't9', layer: 'top', a: { x: 250, y: 0 }, b: { x: 250, y: 200 }, width: 10, net: 'OUT' }],
  })
  const result = route(board)
  assert.equal(result.failed, false)
  assert.equal(result.tracks.length, 1, 'same-net copper must not force a detour')
  assert.equal(result.tracks[0].net, 'OUT')
})

test('copper on another layer does not constrain the route', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'bottom'),
      padAt('J2', { x: 400, y: 100 }, 'OUT', 'bottom'),
    ],
    tracks: [{ id: 'g1', layer: 'top', a: { x: 250, y: 0 }, b: { x: 250, y: 200 }, width: 10, net: 'GND' }],
  })
  const result = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    { layer: 'bottom' },
  )
  assert.equal(result.failed, false)
  assert.equal(result.tracks.length, 1)
  assert.equal(result.tracks[0].layer, 'bottom')
})

test('a wall that cannot be passed fails without editing the document', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
    ],
    tracks: [
      { id: 'g1', layer: 'top', a: { x: 100, y: -2000 }, b: { x: 100, y: 2000 }, width: 10, net: 'GND' },
    ],
  })
  const before = serializePcb(board)
  const result = route(board)
  assert.equal(result.failed, true)
  assert.equal(result.reason, 'unreachable')
  assert.deepEqual(result.tracks, [])
  assert.equal(result.pcb, board)
  assert.equal(serializePcb(result.pcb), before)
})

test('degenerate requests fail with a reason', () => {
  const board = twoPads()
  const same = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J1', pad: '1' },
  )
  assert.equal(same.failed, true)
  assert.equal(same.reason, 'same-position')
  assert.deepEqual(same.tracks, [])

  const missing = routePcbConnection(board, { ref: 'J1', pad: '1' }, { ref: 'X9', pad: '1' })
  assert.equal(missing.failed, true)
  assert.equal(missing.reason, 'unknown-pad')
})

test('a route between different or unknown nets claims no net', () => {
  const different = pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT'), padAt('J2', { x: 400, y: 100 }, 'GND')],
  })
  const first = route(different)
  assert.equal(first.failed, false)
  assert.equal('net' in first.tracks[0], false)

  const unknown = pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT'), padAt('J2', { x: 400, y: 100 }, undefined)],
  })
  const second = route(unknown)
  assert.equal(second.failed, false)
  assert.equal('net' in second.tracks[0], false)
})

test('a route with unknown net treats every other copper item as an obstacle', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, undefined),
      padAt('J2', { x: 400, y: 100 }, undefined),
    ],
    tracks: [{ id: 'g1', layer: 'top', a: { x: 250, y: 0 }, b: { x: 250, y: 200 }, width: 10, net: 'OUT' }],
  })
  const result = route(board)
  assert.equal(result.failed, false)
  assert.ok(result.tracks.length >= 3, 'unknown net must not be treated as same-net')
})

test('new track ids continue without reusing existing ids', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
    ],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, width: 10, net: 'GND' },
      { id: 't3', layer: 'top', a: { x: 0, y: 20 }, b: { x: 10, y: 20 }, width: 10, net: 'GND' },
    ],
  })
  const result = route(board)
  assert.equal(result.failed, false)
  assert.equal(result.tracks[0].id, 't2')
})

test('routing the same request twice is deterministic', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
      padAt('J3', { x: 250, y: 100 }, 'GND'),
    ],
  })
  const first = route(board, { width: 10, clearance: 5 })
  const second = route(board, { width: 10, clearance: 5 })
  assert.equal(serializePcb(first.pcb), serializePcb(second.pcb))
  assert.deepEqual(first.tracks, second.tracks)
})

/** A wall of another net that spans the whole board on the top layer. */
const WALL = { id: 'w1', layer: 'top', a: { x: 250, y: 0 }, b: { x: 250, y: 800 }, width: 10, net: 'GND' } as const

test('allowVias drops to the other layer through vias and clears the wall', () => {
  const board = pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT'), padAt('J2', { x: 400, y: 100 }, 'OUT')],
    tracks: [{ ...WALL }],
  })
  const result = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    { allowVias: true },
  )
  assert.equal(result.failed, false)
  assert.equal(result.vias.length, 2, 'one via down before the wall and one back up after it')
  const layers = new Set(result.tracks.map((track) => track.layer))
  assert.deepEqual([...layers].sort(), ['bottom', 'top'])
  // The through-hole via has to keep the wall's copper clearance on both layers.
  for (const via of result.vias) {
    assert.ok(Math.abs(via.at.x - 250) >= 10, `via at x=${via.at.x} is too close to the wall`)
    assert.equal(via.drill, 3)
    assert.equal(via.pad, 6)
    assert.equal(via.net, 'OUT')
  }
  const check = checkPcb(result.pcb)
  assert.equal(check.summary.errors, 0, check.issues.map((issue) => issue.message).join('\n'))
})

test('allowVias routes from pads on different layers with a via', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'),
      padAt('J2', { x: 400, y: 100 }, 'OUT', 'bottom'),
    ],
  })
  const result = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    { allowVias: true },
  )
  assert.equal(result.failed, false)
  assert.equal(result.vias.length, 1)
  assert.equal(result.pcb.vias.length, 1)
  assert.equal(checkPcb(result.pcb).summary.errors, 0)
})

test('allowVias reuses a same-net via at the same point instead of adding another', () => {
  const via = { at: { x: 250, y: 100 }, drill: 3, pad: 6, from: 'top' as const, to: 'bottom' as const, net: 'OUT' }
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'),
      padAt('J2', { x: 400, y: 100 }, 'OUT', 'bottom'),
    ],
    vias: [{ ...via }],
  })
  const result = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    { allowVias: true },
  )
  assert.equal(result.failed, false)
  assert.equal(result.vias.length, 0, 'the existing via already joins the two layers')
  assert.equal(result.pcb.vias.length, 1)
  assert.deepEqual(result.pcb.vias[0], via)
  assert.equal(result.tracks.length, 2)
  assert.deepEqual(
    result.tracks.map((track) => track.layer).sort(),
    ['bottom', 'top'],
  )
})

test('routeAllPcb spans a three-pad net with a minimum spanning tree', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 300, y: 100 }, 'OUT'),
      padAt('J3', { x: 500, y: 100 }, 'OUT'),
    ],
  })
  const result = routeAllPcb(board)
  assert.equal(result.routed, 2)
  assert.deepEqual(result.failed, [])
  assert.equal(result.tracks.length, 2)
  assert.equal(result.vias.length, 0)
  assert.equal(checkPcb(result.pcb).summary.errors, 0)
  assert.equal(result.pcb.tracks.length, 2)
})

test('routeAllPcb passes allowVias through to a net that spans both layers', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'),
      padAt('J2', { x: 400, y: 100 }, 'OUT', 'bottom'),
      padAt('J3', { x: 400, y: 300 }, 'OUT', 'bottom'),
    ],
  })
  const result = routeAllPcb(board, { allowVias: true })
  assert.equal(result.routed, 2)
  assert.deepEqual(result.failed, [])
  assert.equal(result.vias.length, 1)
  assert.equal(result.pcb.vias.length, 1)
  assert.equal(checkPcb(result.pcb).summary.errors, 0)
})

test('routeAllPcb is deterministic', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'),
      padAt('J2', { x: 400, y: 100 }, 'OUT', 'bottom'),
      padAt('J3', { x: 400, y: 300 }, 'OUT', 'bottom'),
    ],
  })
  const first = routeAllPcb(board, { allowVias: true })
  const second = routeAllPcb(board, { allowVias: true })
  assert.equal(serializePcb(first.pcb), serializePcb(second.pcb))
  assert.deepEqual(first.tracks, second.tracks)
  assert.deepEqual(first.vias, second.vias)
})

/** Four tracks forming a closed box around `at`, on the top layer. */
function cage(at: Point): PcbDesign['tracks'] {
  const [left, top, right, bottom] = [at.x - 30, at.y - 30, at.x + 30, at.y + 30]
  return [
    { id: 'b1', layer: 'top', a: { x: left, y: top }, b: { x: right, y: top }, width: 10, net: 'VCC' },
    { id: 'b2', layer: 'top', a: { x: right, y: top }, b: { x: right, y: bottom }, width: 10, net: 'VCC' },
    { id: 'b3', layer: 'top', a: { x: right, y: bottom }, b: { x: left, y: bottom }, width: 10, net: 'VCC' },
    { id: 'b4', layer: 'top', a: { x: left, y: bottom }, b: { x: left, y: top }, width: 10, net: 'VCC' },
  ]
}

test('routeAllPcb reports a failed edge and keeps the rest when stopOnFailure is off', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 200, y: 400 }, 'GND'),
      padAt('J2', { x: 600, y: 400 }, 'GND'),
      padAt('J3', { x: 100, y: 100 }, 'OUT'),
      padAt('J4', { x: 400, y: 100 }, 'OUT'),
    ],
    tracks: cage({ x: 200, y: 400 }),
  })
  const result = routeAllPcb(board)
  assert.equal(result.failed.length, 1)
  assert.equal(result.failed[0]?.net, 'GND')
  assert.equal(result.routed, 1)
  assert.equal(result.tracks.length, 1)
  assert.equal(result.pcb.tracks.length, 1 + board.tracks.length)
})

test('routeAllPcb stopOnFailure rolls the board back untouched', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 200, y: 400 }, 'GND'),
      padAt('J2', { x: 600, y: 400 }, 'GND'),
      padAt('J3', { x: 100, y: 100 }, 'OUT'),
      padAt('J4', { x: 400, y: 100 }, 'OUT'),
    ],
    tracks: cage({ x: 200, y: 400 }),
  })
  const before = serializePcb(board)
  const result = routeAllPcb(board, { stopOnFailure: true })
  assert.equal(result.routed, 0)
  assert.equal(result.failed.length, 1)
  assert.deepEqual(result.tracks, [])
  assert.deepEqual(result.vias, [])
  assert.equal(serializePcb(result.pcb), before)
})

test('routeAllPcb only routes the nets it is given', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 400, y: 100 }, 'OUT'),
      padAt('J3', { x: 100, y: 400 }, 'GND'),
      padAt('J4', { x: 400, y: 400 }, 'GND'),
    ],
  })
  const result = routeAllPcb(board, { nets: ['GND'] })
  assert.equal(result.routed, 1)
  assert.equal(result.tracks.length, 1)
  assert.ok(result.tracks.every((track) => track.net === 'GND'))
})

test('an empty selection routes nothing', () => {
  const board = pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT')],
  })
  const result = routeAllPcb(board)
  assert.equal(result.routed, 0)
  assert.deepEqual(result.tracks, [])
  assert.deepEqual(result.failed, [])
})

function throughHolePadAt(ref: string, at: Point, net: string): PcbFootprint {
  return {
    ref,
    at,
    pads: [
      {
        id: '1',
        at: { x: 0, y: 0 },
        size: { w: 30, h: 30 },
        layer: 'top',
        shape: 'rect',
        throughHole: true,
        drill: 4,
        net,
      },
    ],
  }
}

test('a single-layer route blocked by copper that runs off the board fails as unreachable', () => {
  const board = pcb({
    board: { width: 300, height: 200 },
    footprints: [padAt('J1', { x: 60, y: 100 }, 'OUT'), padAt('J2', { x: 240, y: 100 }, 'OUT')],
    // The wall leaves the board at both ends, so the only detours are off board.
    tracks: [{ id: 'g1', layer: 'top', a: { x: 150, y: -100 }, b: { x: 150, y: 300 }, width: 10, net: 'GND' }],
  })
  const before = serializePcb(board)
  const result = route(board)
  assert.equal(result.failed, true)
  assert.equal(result.reason, 'unreachable')
  assert.deepEqual(result.tracks, [])
  assert.deepEqual(result.vias, [])
  // Negative coordinates would leave the board, which the router must refuse.
  for (const track of result.tracks) {
    for (const at of [track.a, track.b]) {
      assert.ok(at.x >= 0 && at.x <= 300 && at.y >= 0 && at.y <= 200, `track point ${at.x},${at.y} is off board`)
    }
  }
  assert.equal(serializePcb(result.pcb), before)
})

test('a through-hole pad routes straight from the bottom layer without a via', () => {
  const board = pcb({
    footprints: [throughHolePadAt('J1', { x: 100, y: 100 }, 'OUT'), throughHolePadAt('J2', { x: 400, y: 100 }, 'OUT')],
  })
  const result = routePcbConnection(
    board,
    { ref: 'J1', pad: '1' },
    { ref: 'J2', pad: '1' },
    { layer: 'bottom' },
  )
  assert.equal(result.failed, false)
  assert.equal(result.vias.length, 0, 'a through-hole pad reaches the bottom layer without a via')
  assert.equal(result.tracks.length, 1)
  assert.equal(result.tracks[0].layer, 'bottom')
  assert.equal(result.pcb.vias.length, 0)
  assert.equal(checkPcb(result.pcb).summary.errors, 0)
})

test('routeAllPcb skips an edge that same-net copper already connects', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 300, y: 100 }, 'OUT'),
      padAt('J3', { x: 500, y: 100 }, 'OUT'),
    ],
    tracks: [{ id: 't0', layer: 'top', a: { x: 100, y: 100 }, b: { x: 300, y: 100 }, width: 2, net: 'OUT' }],
  })
  const before = serializePcb(board)
  const result = routeAllPcb(board)
  // J1 and J2 are already one electrical node, so only J2 to J3 needs copper,
  // yet both spanning edges count as satisfied.
  assert.equal(result.routed, 2)
  assert.deepEqual(result.failed, [])
  assert.equal(result.tracks.length, 1)
  assert.deepEqual(result.tracks[0].a, { x: 300, y: 100 })
  assert.deepEqual(result.tracks[0].b, { x: 500, y: 100 })
  assert.equal(result.pcb.tracks.length, 2)
  assert.equal(serializePcb(board), before)
})

test('routeAllPcb retries failed edges first and completes a board one greedy pass cannot', () => {
  // AAA is a full-height wall that leaves no legal detour for ZZZ on one layer.
  const board = pcb({
    board: { width: 1000, height: 800 },
    footprints: [
      padAt('J1', { x: 500, y: 15 }, 'AAA'),
      padAt('J2', { x: 500, y: 785 }, 'AAA'),
      padAt('J3', { x: 100, y: 100 }, 'ZZZ'),
      padAt('J4', { x: 900, y: 100 }, 'ZZZ'),
    ],
  })

  // A single greedy pass in net order routes the wall first and then fails.
  const wall = routeAllPcb(board, { nets: ['AAA'] })
  assert.deepEqual(wall.failed, [])
  const stuck = routeAllPcb(wall.pcb, { nets: ['ZZZ'] })
  assert.equal(stuck.routed, 0)
  assert.equal(stuck.failed.length, 1)
  assert.equal(stuck.failed[0]?.reason, 'unreachable')

  // routeAllPcb notices the failure and retries with the failed edge first, so
  // ZZZ draws its track and AAA detours around it.
  const result = routeAllPcb(board)
  assert.equal(result.routed, 2)
  assert.deepEqual(result.failed, [])
  assert.ok(result.tracks.length >= 4, `expected AAA to detour, got ${result.tracks.length} track(s)`)
  assert.equal(checkPcb(result.pcb).summary.errors, 0)
})

