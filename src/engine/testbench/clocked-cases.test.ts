import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addJunction,
  addLabel,
  addPart,
  addWire,
  connectPins,
  connectPoints,
  createDesign,
  type Design,
} from '../index.ts'
import { MAX_CLOCKED_CYCLES, parseTestbench, runTestbench, serializeTestbench } from './testbench.ts'

/**
 * A 74HC74 wired as a toggle: QN back to D, clock from a CLOCK part, Q on a
 * labelled net. Q therefore flips on every rising edge.
 */
function toggleDesign(): Design {
  let design = createDesign({ sheet: { width: 1600, height: 1600 } })
  design = addPart(design, { symbol: '74HC74', at: { x: 700, y: 800 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 900, y: 200 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 500, y: 1300 } }).design
  design = addPart(design, { symbol: 'CLOCK', at: { x: 100, y: 700 }, ref: 'CK1' }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 100, y: 900 }, ref: 'PR1' }).design
  design = connectPins(design, { ref: '#PWR1', pin: '1' }, { ref: 'U1', pin: '14' }).design
  design = connectPins(design, { ref: '#PWR2', pin: '1' }, { ref: 'U1', pin: '7' }).design
  design = connectPins(design, { ref: 'CK1', pin: '1' }, { ref: 'U1', pin: '3' }).design
  design = connectPins(design, { ref: 'U1', pin: '5' }, { ref: 'PR1', pin: '1' }).design
  design = addLabel(design, 'Q', { x: 100, y: 900 })
  // QN back to D, routed around the left of the body so it touches no pin.
  design = connectPoints(design, { x: 500, y: 1000 }, { x: 300, y: 600 }).design
  design = addWire(design, { x: 300, y: 600 }, { x: 500, y: 600 }).design
  return design
}

function bench(cases: unknown[]): ReturnType<typeof parseTestbench> {
  return parseTestbench({ version: 1, cases })
}

test('a clocked case asserts the level after the given number of cycles', () => {
  const design = toggleDesign()
  const result = runTestbench(
    design,
    bench([
      { name: 'after one edge', cycles: 1, expect: { Q: '1' } },
      { name: 'after two edges', cycles: 2, expect: { Q: '0' } },
      { name: 'after three edges', cycles: 3, expect: { Q: '1' } },
    ]),
  )
  assert.equal(result.failed, 0)
  assert.equal(result.passed, 3)
})

test('a clocked case reports the level it actually sampled', () => {
  const result = runTestbench(
    toggleDesign(),
    bench([{ name: 'wrong edge', cycles: 2, expect: { Q: '1' } }]),
  )
  assert.equal(result.failed, 1)
  const expectation = result.cases[0]?.expectations[0]
  assert.equal(expectation?.expected, '1')
  assert.equal(expectation?.actual, '0')
})

test('combinational and clocked cases can share one testbench', () => {
  const result = runTestbench(
    toggleDesign(),
    bench([
      { name: 'supply rails', expect: { VCC: '1', GND: '0' } },
      { name: 'clocked', cycles: 1, expect: { Q: '1' } },
    ]),
  )
  assert.equal(result.passed, 2)
})

test('cycles must be a positive integer within the clocked limit', () => {
  for (const cycles of [0, -1, 1.5, MAX_CLOCKED_CYCLES + 1, '2']) {
    assert.throws(
      () => bench([{ name: 'bad', cycles, expect: { Q: '1' } }]),
      /cycles must be an integer/,
      `cycles=${String(cycles)} should be rejected`,
    )
  }
})

test('cycles survives canonical serialization and round-trips', () => {
  const text = serializeTestbench(
    bench([{ name: 'two edges', states: { ST2: '1' }, cycles: 2, expect: { Q: '0', A: '1' } }]),
  )
  assert.equal(text, serializeTestbench(parseTestbench(text)))
  assert.match(text, /"cycles": 2/)
  // Setup fields stay before the assertion, so a case still reads top to bottom.
  assert.ok(text.indexOf('"cycles"') < text.indexOf('"expect"'))
})

test('a clocked case is deterministic', () => {
  const design = toggleDesign()
  const testbench = bench([{ name: 'two edges', cycles: 2, expect: { Q: '0' } }])
  assert.deepEqual(runTestbench(design, testbench), runTestbench(design, testbench))
})

test('strict mode fails a clocked case that reports a diagnostic', () => {
  // A second driver on the Q net makes every cycle contended, so the level is X.
  let design = toggleDesign()
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 300, y: 900 }, ref: 'ST1' }).design
  // The existing Q wire runs through (300,900), so it needs a junction to tap it.
  design = addJunction(design, { x: 300, y: 900 })

  const testbench = bench([
    { name: 'contended', states: { ST1: '1' }, cycles: 2, expect: { Q: 'X' } },
  ])

  const lenient = runTestbench(design, testbench)
  assert.equal(lenient.failed, 0, 'without strict the level comparison is all that matters')

  const strict = runTestbench(design, testbench, { strict: true })
  assert.equal(strict.failed, 1, 'strict turns the diagnostic into a failure')
  assert.ok((strict.cases[0]?.diagnostics.length ?? 0) > 0)
})
