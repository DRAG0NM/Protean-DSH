import { test } from 'node:test'
import assert from 'node:assert/strict'

import { segmentDistance } from './geometry.ts'
import { serializePcb } from './document.ts'
import { routePcbConnection } from './route.ts'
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
  assert.equal(track.width, 10)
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
