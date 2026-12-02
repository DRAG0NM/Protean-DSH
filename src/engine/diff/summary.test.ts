import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDesign, type Design } from '../design.ts'
import { addJunction, addLabel, addPart, addWire, deleteWire, rotatePart } from '../edits.ts'
import { diffDesigns, formatDesignDiff, hasDesignDiff } from './index.ts'

/** A supply-to-ground divider: VCC - R1 - OUT - R2 - GND. */
function dividerDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 100, y: 100 } }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '10k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 220 }, ref: 'R2', value: '22k' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 100, y: 280 } }).design
  design = addWire(design, { x: 100, y: 100 }, { x: 100, y: 120 }).design
  design = addWire(design, { x: 100, y: 160 }, { x: 100, y: 200 }).design
  design = addWire(design, { x: 100, y: 240 }, { x: 100, y: 280 }).design
  design = addLabel(design, 'OUT', { x: 100, y: 160 })
  return design
}

test('an empty diff formats as one clear sentence', () => {
  const diff = diffDesigns(dividerDesign(), dividerDesign())
  assert.equal(hasDesignDiff(diff), false)
  assert.equal(formatDesignDiff(diff), 'No differences: the two designs are identical.')
})

test('a diff with a renamed net and an added part formats every section', () => {
  let after = addLabel(dividerDesign(), 'VMID', { x: 100, y: 160 })
  after = addPart(after, { symbol: 'C', ref: 'C1', at: { x: 400, y: 400 }, value: '100n' }).design

  const diff = diffDesigns(dividerDesign(), after)
  assert.equal(hasDesignDiff(diff), true)
  assert.equal(
    formatDesignDiff(diff),
    [
      'Schematic diff',
      'Parts: +1 -0 ~0',
      '  + C1 C (100n) at 400,400',
      'Nets: +0 -0 ~1',
      '  ~ renamed OUT -> VMID',
      'Geometry: wires +0 -0, junctions +0 -0',
      'Connectivity: unchanged',
    ].join('\n'),
  )
})

test('pin moves format as before and after net names', () => {
  // A half turn moves R2 pin 1 to ground and pin 2 to the OUT net.
  const diff = diffDesigns(dividerDesign(), rotatePart(dividerDesign(), 'R2', 2))
  assert.equal(
    formatDesignDiff(diff),
    [
      'Schematic diff',
      'Parts: +0 -0 ~1',
      '  ~ R2: rotation 0 -> 180',
      'Nets: +0 -0 ~2',
      '  ~ R2.2: GND -> OUT',
      '  ~ R2.1: OUT -> GND',
      'Geometry: wires +0 -0, junctions +0 -0',
      'Connectivity: changed',
    ].join('\n'),
  )
})

test('a split lists the resulting nets and the pins that moved', () => {
  let before = createDesign()
  before = addPart(before, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '1k' }).design
  before = addPart(before, { symbol: 'R', at: { x: 100, y: 220 }, ref: 'R2', value: '1k' }).design
  before = addWire(before, { x: 100, y: 160 }, { x: 100, y: 200 }).design
  before = addLabel(before, 'A', { x: 100, y: 160 })

  let after = deleteWire(before, 'w1')
  after = addLabel(after, 'B', { x: 100, y: 200 })

  const diff = diffDesigns(before, after)
  assert.equal(
    formatDesignDiff(diff),
    [
      'Schematic diff',
      'Parts: +0 -0 ~0',
      'Nets: +0 -0 ~1',
      '  ~ A split into A, B',
      '    R2.1: A -> B',
      'Geometry: wires +0 -1, junctions +0 -0',
      'Connectivity: changed',
    ].join('\n'),
  )
})

test('geometry-only changes still format with empty part and net sections', () => {
  let after = addWire(dividerDesign(), { x: 100, y: 60 }, { x: 100, y: 100 }).design
  after = addJunction(after, { x: 100, y: 100 })

  const diff = diffDesigns(dividerDesign(), after)
  assert.equal(
    formatDesignDiff(diff),
    [
      'Schematic diff',
      'Parts: +0 -0 ~0',
      'Nets: +0 -0 ~0',
      'Geometry: wires +1 -0, junctions +1 -0',
      'Connectivity: unchanged',
    ].join('\n'),
  )
})
