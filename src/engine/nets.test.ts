import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addJunction,
  addPart,
  addWire,
  createDesign,
  deriveNetlist,
  netOfPin,
} from './index.ts'
import { crossingDesign, dividerDesign } from '../testing.ts'

test('a divider becomes three nets', () => {
  const netlist = deriveNetlist(dividerDesign())
  assert.deepEqual(
    netlist.nets.map((net) => net.name),
    ['GND', 'OUT', 'VCC'],
  )
  const pins = (name: string): string[] =>
    (netlist.nets.find((net) => net.name === name)?.pins ?? []).map((pin) => pin.ref)
  assert.deepEqual(pins('VCC'), ['#PWR1', 'R1'])
  assert.deepEqual(pins('OUT'), ['R1', 'R2'])
  assert.deepEqual(pins('GND'), ['#PWR2', 'R2'])
  assert.equal(netOfPin(netlist, 'R1', '2'), 'OUT')
  assert.equal(netOfPin(netlist, 'R2', '1'), 'OUT')
})

test('a wire end tapping another wire joins the net', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 0, y: 0 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 100, y: 0 } }).design
  design = addWire(design, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  design = addWire(design, { x: 50, y: 0 }, { x: 50, y: 50 }).design
  const netlist = deriveNetlist(design)
  assert.equal(netlist.nets.length, 1)
})

test('crossing wires stay apart until a junction is added', () => {
  const apart = deriveNetlist(crossingDesign())
  assert.equal(apart.nets.length, 2)
  assert.ok(apart.diagnostics.some((entry) => entry.code === 'crossing-wires-without-junction'))

  const joined = deriveNetlist(addJunction(crossingDesign(), { x: 50, y: 0 }))
  assert.equal(joined.nets.length, 1)
  assert.ok(joined.diagnostics.some((entry) => entry.code === 'conflicting-power'))
  assert.ok(!joined.diagnostics.some((entry) => entry.code === 'crossing-wires-without-junction'))
})

test('a pin stranded in a wire is reported, not connected', () => {
  let design = createDesign()
  design = addWire(design, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  design = addPart(design, { symbol: 'R', at: { x: 50, y: 20 } }).design
  const netlist = deriveNetlist(design)
  assert.ok(netlist.diagnostics.some((entry) => entry.code === 'pin-in-wire-without-junction'))
  assert.equal(netOfPin(netlist, 'R1', '1'), null)
})

test('pin order and net order are deterministic', () => {
  const first = deriveNetlist(dividerDesign())
  const second = deriveNetlist(dividerDesign())
  assert.deepEqual(first, second)
})
