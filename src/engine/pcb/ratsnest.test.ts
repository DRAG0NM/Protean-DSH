import { test } from 'node:test'
import assert from 'node:assert/strict'

import { dividerDesign } from '../../testing.ts'
import { pcbFromDesign } from './import.ts'
import { analyzePcbConnectivity } from './ratsnest.ts'
import { routeAllPcb } from './route.ts'
import type { PcbDesign, PcbFootprint } from './document.ts'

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
  at: { x: number; y: number },
  net: string | undefined,
  layer: 'top' | 'bottom' = 'top',
  throughHole = false,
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
        ...(throughHole ? { throughHole: true, drill: 4 } : {}),
        ...(net === undefined ? {} : { net }),
      },
    ],
  }
}

test('same-layer copper joins pads and leaves every other pair as a flywire', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 300, y: 100 }, 'OUT'),
      padAt('J3', { x: 500, y: 100 }, 'OUT'),
      padAt('K1', { x: 100, y: 400 }, 'GND'),
      padAt('K2', { x: 300, y: 400 }, 'GND'),
    ],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 100, y: 100 }, b: { x: 300, y: 100 }, width: 2, net: 'OUT' },
      { id: 't2', layer: 'top', a: { x: 100, y: 400 }, b: { x: 300, y: 400 }, width: 2, net: 'GND' },
    ],
  })
  const conn = analyzePcbConnectivity(board)
  assert.equal(conn.nets, 2)
  assert.equal(conn.routedNets, 1, 'GND is fully connected; OUT still needs one flywire')
  assert.equal(conn.unroutedCount, 1)
  assert.deepEqual(conn.unrouted, [
    { net: 'OUT', from: { ref: 'J2', pad: '1' }, to: { ref: 'J3', pad: '1' }, distance: 200 },
  ])
})

test('a via bridges a top and a bottom track into one net', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'),
      padAt('J2', { x: 300, y: 100 }, 'OUT', 'bottom'),
    ],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 100, y: 100 }, b: { x: 200, y: 100 }, width: 2, net: 'OUT' },
      { id: 't2', layer: 'bottom', a: { x: 200, y: 100 }, b: { x: 300, y: 100 }, width: 2, net: 'OUT' },
    ],
    vias: [{ at: { x: 200, y: 100 }, drill: 3, pad: 6, from: 'top', to: 'bottom', net: 'OUT' }],
  })
  const conn = analyzePcbConnectivity(board)
  assert.equal(conn.nets, 1)
  assert.equal(conn.routedNets, 1)
  assert.equal(conn.unroutedCount, 0)

  // Removing the via separates the layers again.
  const broken = analyzePcbConnectivity({ ...board, vias: [] })
  assert.equal(broken.routedNets, 0)
  assert.equal(broken.unroutedCount, 1)
})

test('a through-hole pad bridges both layers, a surface-mount pad does not', () => {
  const footprints = [
    padAt('J1', { x: 100, y: 100 }, 'OUT', 'top', true),
    padAt('J2', { x: 300, y: 100 }, 'OUT', 'bottom'),
  ]
  const tracks = [
    { id: 't1', layer: 'bottom', a: { x: 100, y: 100 }, b: { x: 300, y: 100 }, width: 2, net: 'OUT' },
  ]
  const throughHole = analyzePcbConnectivity(pcb({ footprints, tracks }))
  assert.equal(throughHole.routedNets, 1)
  assert.equal(throughHole.unroutedCount, 0)

  // The same copper with a top-only pad cannot reach the bottom track.
  const surfaceMount = pcb({
    footprints: [padAt('J1', { x: 100, y: 100 }, 'OUT', 'top'), footprints[1]],
    tracks,
  })
  const broken = analyzePcbConnectivity(surfaceMount)
  assert.equal(broken.routedNets, 0)
  assert.equal(broken.unroutedCount, 1)
})

test('a track that ends on another track forms a conducting T junction', () => {
  const board = pcb({
    footprints: [
      padAt('J1', { x: 100, y: 100 }, 'OUT'),
      padAt('J2', { x: 300, y: 100 }, 'OUT'),
      padAt('J3', { x: 200, y: 200 }, 'OUT'),
    ],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 100, y: 100 }, b: { x: 300, y: 100 }, width: 2, net: 'OUT' },
      { id: 't2', layer: 'top', a: { x: 200, y: 100 }, b: { x: 200, y: 200 }, width: 2, net: 'OUT' },
    ],
  })
  const conn = analyzePcbConnectivity(board)
  assert.equal(conn.nets, 1)
  assert.equal(conn.routedNets, 1)
  assert.equal(conn.unroutedCount, 0)
})

test('unrouted flywires follow a natural, stable order', () => {
  const build = (): PcbDesign =>
    pcb({
      footprints: [
        padAt('J10', { x: 300, y: 100 }, 'NET2'),
        padAt('J2', { x: 100, y: 100 }, 'NET2'),
        padAt('J3', { x: 500, y: 100 }, 'NET2'),
        padAt('K3', { x: 400, y: 400 }, 'NET10'),
        padAt('K1', { x: 100, y: 400 }, 'NET10'),
        padAt('K2', { x: 200, y: 400 }, 'NET10'),
      ],
    })
  const expected = [
    { net: 'NET2', from: { ref: 'J2', pad: '1' }, to: { ref: 'J10', pad: '1' }, distance: 200 },
    { net: 'NET2', from: { ref: 'J3', pad: '1' }, to: { ref: 'J10', pad: '1' }, distance: 200 },
    { net: 'NET10', from: { ref: 'K1', pad: '1' }, to: { ref: 'K2', pad: '1' }, distance: 100 },
    { net: 'NET10', from: { ref: 'K2', pad: '1' }, to: { ref: 'K3', pad: '1' }, distance: 200 },
  ]
  const first = analyzePcbConnectivity(build())
  assert.deepEqual(first.unrouted, expected)

  // Document array order never changes the answer.
  const shuffled = build()
  shuffled.footprints.reverse()
  for (const footprint of shuffled.footprints) footprint.pads.reverse()
  assert.deepEqual(analyzePcbConnectivity(shuffled), first)
  assert.deepEqual(analyzePcbConnectivity(build()), first)
})

test('pcbFromDesign, routeAllPcb and analyzePcbConnectivity close the loop', () => {
  const imported = pcbFromDesign(dividerDesign())
  const routed = routeAllPcb(imported.pcb)
  assert.deepEqual(routed.failed, [])
  assert.ok(routed.tracks.length >= 1)
  assert.deepEqual(routed.pcb.vias, [])

  const conn = analyzePcbConnectivity(routed.pcb)
  assert.equal(conn.nets, 1, 'only the labelled OUT net has pads on both resistors')
  assert.equal(conn.routedNets, 1)
  assert.equal(conn.unroutedCount, 0)
  assert.deepEqual(conn.unrouted, [])
})
