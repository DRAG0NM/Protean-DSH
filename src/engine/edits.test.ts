import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addPart,
  connectPins,
  createDesign,
  deletePart,
  deriveNetlist,
  netOfPin,
  partPin,
  rotatePart,
  type Design,
} from './index.ts'

function pair(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 200 }, ref: 'R2', value: '1k' }).design
  return design
}

test('connectPins puts two pins on one net', () => {
  const result = connectPins(pair(), { ref: 'R1', pin: '2' }, { ref: 'R2', pin: '1' })
  assert.equal(result.alreadyConnected, false)
  assert.equal(result.wires.length, 1)
  const netlist = deriveNetlist(result.design)
  assert.equal(netOfPin(netlist, 'R1', '2'), netOfPin(netlist, 'R2', '1'))
  assert.notEqual(netOfPin(netlist, 'R1', '2'), null)
})

test('connecting the same pins twice is a no-op', () => {
  const first = connectPins(pair(), { ref: 'R1', pin: '2' }, { ref: 'R2', pin: '1' })
  const second = connectPins(first.design, { ref: 'R1', pin: '2' }, { ref: 'R2', pin: '1' })
  assert.equal(second.alreadyConnected, true)
  assert.equal(second.design, first.design)
  assert.deepEqual(second.wires, [])
})

test('deletePart takes the wires on its pins with it', () => {
  const connected = connectPins(pair(), { ref: 'R1', pin: '2' }, { ref: 'R2', pin: '1' })
  const pruned = deletePart(connected.design, 'R2')
  assert.equal(pruned.parts.length, 1)
  assert.equal(pruned.wires.length, 0)
})

test('rotating a part moves its pins', () => {
  const design = pair()
  const before = partPin(design.parts[0], '1').at
  const turned = rotatePart(design, 'R1', 1)
  const after = partPin(turned.parts[0], '1').at
  assert.deepEqual(before, { x: 100, y: 80 })
  assert.deepEqual(after, { x: 120, y: 100 })
})

test('an unknown pin names the pins that do exist', () => {
  const design = pair()
  assert.throws(() => partPin(design.parts[0], '7'), /has no pin 7; pins are/)
})
