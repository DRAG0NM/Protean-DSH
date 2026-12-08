import { test } from 'node:test'
import assert from 'node:assert/strict'

import type { PcbDesign } from './document.ts'
import { moveFootprint, rotateFootprint } from './edits.ts'
import { DesignError } from '../util.ts'

/** One 0603-style part with a rectangular and a circular pad, plus a bystander. */
function board(): PcbDesign {
  return {
    version: 1,
    board: { width: 1000, height: 800 },
    footprints: [
      {
        ref: 'U1',
        at: { x: 200, y: 300 },
        pads: [
          {
            id: '1',
            at: { x: 20, y: 0 },
            size: { w: 30, h: 10 },
            layer: 'top',
            shape: 'rect',
            net: 'A',
          },
          {
            id: '2',
            at: { x: 0, y: -20 },
            size: { w: 20, h: 20 },
            layer: 'top',
            shape: 'circle',
            net: 'B',
          },
        ],
      },
      {
        ref: 'R1',
        at: { x: 600, y: 400 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: -15 },
            size: { w: 12, h: 8 },
            layer: 'bottom',
            shape: 'rect',
          },
        ],
      },
    ],
    tracks: [],
    vias: [],
  }
}

function footprintOf(pcb: PcbDesign, ref: string) {
  const footprint = pcb.footprints.find((entry) => entry.ref === ref)
  assert.ok(footprint, `footprint ${ref} is missing`)
  return footprint
}

test('moving a footprint changes only its origin', () => {
  const before = board()
  const moved = moveFootprint(before, 'U1', { x: 250, y: 350 })

  assert.deepEqual(footprintOf(moved, 'U1').at, { x: 250, y: 350 })
  assert.deepEqual(
    footprintOf(moved, 'U1').pads.map((pad) => pad.at),
    footprintOf(before, 'U1').pads.map((pad) => pad.at),
  )
  assert.deepEqual(footprintOf(moved, 'R1'), footprintOf(before, 'R1'))
  assert.deepEqual(footprintOf(before, 'U1').at, { x: 200, y: 300 }, 'the input must be untouched')
  assert.notEqual(moved, before)
  assert.notEqual(footprintOf(moved, 'U1').pads, footprintOf(before, 'U1').pads)
})

test('moving a footprint rounds the point onto the tick grid', () => {
  const moved = moveFootprint(board(), 'R1', { x: 10.4, y: 20.6 })
  assert.deepEqual(footprintOf(moved, 'R1').at, { x: 10, y: 21 })
})

test('a 90 degree rotation turns pad offsets clockwise and swaps a rect pad', () => {
  const rotated = rotateFootprint(board(), 'U1', 90)
  const pads = footprintOf(rotated, 'U1').pads

  // (20, 0) -> (0, 20): the pad that sat to the right now sits below.
  assert.deepEqual(pads[0]?.at, { x: 0, y: 20 })
  assert.deepEqual(pads[0]?.size, { w: 10, h: 30 })
  assert.equal(pads[0]?.net, 'A')
  // (0, -20) -> (20, 0); a circular pad keeps its diameter.
  assert.deepEqual(pads[1]?.at, { x: 20, y: 0 })
  assert.deepEqual(pads[1]?.size, { w: 20, h: 20 })
  assert.equal(pads[0]?.shape, 'rect')
  assert.equal(pads[1]?.shape, 'circle')

  // The footprint origin and every other footprint stay put.
  assert.deepEqual(footprintOf(rotated, 'U1').at, { x: 200, y: 300 })
  assert.deepEqual(footprintOf(rotated, 'R1'), footprintOf(board(), 'R1'))
  // The input board is not modified.
  assert.deepEqual(footprintOf(board(), 'U1').pads[0]?.at, { x: 20, y: 0 })
})

test('180 degrees keeps a rectangular pad size and negates both offsets', () => {
  const rotated = rotateFootprint(board(), 'U1', 180)
  const pads = footprintOf(rotated, 'U1').pads
  assert.deepEqual(pads[0]?.at, { x: -20, y: 0 })
  assert.deepEqual(pads[0]?.size, { w: 30, h: 10 })
  assert.deepEqual(pads[1]?.at, { x: 0, y: 20 })
})

test('270 degrees is the other half turn', () => {
  const rotated = rotateFootprint(board(), 'U1', 270)
  const pads = footprintOf(rotated, 'U1').pads
  // (20, 0) -> (0, -20).
  assert.deepEqual(pads[0]?.at, { x: 0, y: -20 })
  assert.deepEqual(pads[0]?.size, { w: 10, h: 30 })
  assert.deepEqual(pads[1]?.at, { x: -20, y: 0 })
})

test('four quarter turns return the footprint to its start', () => {
  let pcb = board()
  for (let turn = 0; turn < 4; turn += 1) pcb = rotateFootprint(pcb, 'U1', 90)
  assert.deepEqual(pcb, board())
})

test('a rotation never leaves a negative zero behind', () => {
  const pcb: PcbDesign = {
    version: 1,
    board: { width: 100, height: 100 },
    footprints: [
      {
        ref: 'U1',
        at: { x: 0, y: 0 },
        pads: [
          {
            id: '1',
            at: { x: 0, y: 5 },
            size: { w: 4, h: 4 },
            layer: 'top',
            shape: 'rect',
          },
        ],
      },
    ],
    tracks: [],
    vias: [],
  }
  for (const angle of [0, 90, 180, 270]) {
    const at = footprintOf(rotateFootprint(pcb, 'U1', angle), 'U1').pads[0]?.at
    assert.ok(at, 'the pad is missing')
    assert.equal(Object.is(at.x, -0), false, `x is -0 at ${angle} degrees`)
    assert.equal(Object.is(at.y, -0), false, `y is -0 at ${angle} degrees`)
  }
})

test('a zero degree rotation returns an equal copy, not the input', () => {
  const before = board()
  const same = rotateFootprint(before, 'U1', 0)
  assert.deepEqual(same, before)
  assert.notEqual(same, before)
  assert.notEqual(same.footprints, before.footprints)
})

test('an unknown reference is a DesignError for both edits', () => {
  assert.throws(() => moveFootprint(board(), 'U9', { x: 0, y: 0 }), DesignError)
  assert.throws(() => rotateFootprint(board(), 'U9', 90), DesignError)
  assert.throws(() => rotateFootprint(board(), 'U9', 90), /no footprint with reference "U9"/)
})

test('an unsupported rotation is rejected', () => {
  assert.throws(() => rotateFootprint(board(), 'U1', 45), RangeError)
  assert.throws(() => rotateFootprint(board(), 'U1', 45), /rotation must be one of/)
})
