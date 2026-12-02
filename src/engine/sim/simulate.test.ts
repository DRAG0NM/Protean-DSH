import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addPart,
  addWire,
  compareNatural,
  createDesign,
  findPart,
  partPin,
  type Design,
  type Point,
} from '../index.ts'
import { simulate, type LogicLevel, type SimResult } from './index.ts'

/** Absolute position of a pin. */
function pinPoint(design: Design, ref: string, pin: string): Point {
  return partPin(findPart(design, ref), pin).at
}

/** Draw one orthogonal wire between two points. */
function wire(design: Design, a: Point, b: Point): Design {
  return addWire(design, a, b).design
}

/** Draw one wire between two pins. */
function connect(
  design: Design,
  from: { ref: string; pin: string },
  to: { ref: string; pin: string },
): Design {
  return wire(design, pinPoint(design, from.ref, from.pin), pinPoint(design, to.ref, to.pin))
}

/** A 74HC00 on its supply rails: no logic wired yet. */
function withChip(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: '74HC00', at: { x: 500, y: 400 }, ref: 'U1' }).design
  const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 700, y: 0 } })
  design = vcc.design
  const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 800 } })
  design = gnd.design
  design = connect(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '14' })
  design = connect(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '7' })
  return design
}

/** Gate 1 driven by two LOGICSTATEs, output on a probe. */
function nandInputsDesign(): Design {
  let design = withChip()
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 100 }, ref: 'ST1' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 200 }, ref: 'ST2' }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 200, y: 300 }, ref: 'PR1' }).design
  design = connect(design, { ref: 'ST1', pin: '1' }, { ref: 'U1', pin: '1' })
  design = connect(design, { ref: 'ST2', pin: '1' }, { ref: 'U1', pin: '2' })
  design = connect(design, { ref: 'PR1', pin: '1' }, { ref: 'U1', pin: '3' })
  return design
}

/** Gate 1 with both inputs joined: an inverter. */
function inverterDesign(properties?: Record<string, string>): Design {
  let design = withChip()
  design = addPart(design, {
    symbol: 'LOGICSTATE',
    at: { x: 200, y: 100 },
    ref: 'ST1',
    properties,
  }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 200, y: 300 }, ref: 'PR1' }).design
  design = connect(design, { ref: 'ST1', pin: '1' }, { ref: 'U1', pin: '1' })
  design = connect(design, { ref: 'U1', pin: '1' }, { ref: 'U1', pin: '2' })
  design = connect(design, { ref: 'PR1', pin: '1' }, { ref: 'U1', pin: '3' })
  return design
}

/** A powered chip whose first gate has no input wiring at all. */
function floatingDesign(): Design {
  let design = withChip()
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 200, y: 300 }, ref: 'PR1' }).design
  design = connect(design, { ref: 'PR1', pin: '1' }, { ref: 'U1', pin: '3' })
  return design
}

/** The same gate inputs as the truth-table fixture, but with no supply rails. */
function unpoweredDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: '74HC00', at: { x: 500, y: 400 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 100 }, ref: 'ST1' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 200 }, ref: 'ST2' }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 200, y: 300 }, ref: 'PR1' }).design
  design = connect(design, { ref: 'ST1', pin: '1' }, { ref: 'U1', pin: '1' })
  design = connect(design, { ref: 'ST2', pin: '1' }, { ref: 'U1', pin: '2' })
  design = connect(design, { ref: 'PR1', pin: '1' }, { ref: 'U1', pin: '3' })
  return design
}

/** Two stimuli fighting over one net. */
function conflictDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 200 }, ref: 'ST1' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 400, y: 200 }, ref: 'ST2' }).design
  design = wire(design, { x: 200, y: 200 }, { x: 400, y: 200 })
  return design
}

/**
 * Three NAND inverters in a ring: gate 1 drives gate 2, gate 2 drives gate 3,
 * gate 3 drives gate 1. The last hop is routed around the chip so it does not
 * touch any other pin.
 */
function ringDesign(): Design {
  let design = withChip()
  design = connect(design, { ref: 'U1', pin: '1' }, { ref: 'U1', pin: '2' })
  design = connect(design, { ref: 'U1', pin: '4' }, { ref: 'U1', pin: '5' })
  design = connect(design, { ref: 'U1', pin: '9' }, { ref: 'U1', pin: '10' })
  design = connect(design, { ref: 'U1', pin: '3' }, { ref: 'U1', pin: '4' })
  design = connect(design, { ref: 'U1', pin: '6' }, { ref: 'U1', pin: '9' })
  const output = pinPoint(design, 'U1', '8')
  const input = pinPoint(design, 'U1', '1')
  design = wire(design, output, { x: output.x, y: 900 })
  design = wire(design, { x: output.x, y: 900 }, { x: 200, y: 900 })
  design = wire(design, { x: 200, y: 900 }, { x: 200, y: input.y })
  design = wire(design, { x: 200, y: input.y }, input)
  return design
}

function outputOf(result: SimResult, ref: string, pin: string) {
  const part = result.parts.find((entry) => entry.ref === ref)
  assert.ok(part, `part ${ref} is missing from the result`)
  const output = part.outputs.find((entry) => entry.pin === pin)
  assert.ok(output, `output ${ref}.${pin} is missing from the result`)
  return output
}

function levelOf(result: SimResult, ref: string, pin: string): LogicLevel {
  return outputOf(result, ref, pin).level
}

function codesOf(result: SimResult, code: string) {
  return result.diagnostics.filter((entry) => entry.code === code)
}

test('NAND gate passes all four input combinations', () => {
  const design = nandInputsDesign()
  const truthTable = [
    ['0', '0', '1'],
    ['0', '1', '1'],
    ['1', '0', '1'],
    ['1', '1', '0'],
  ] as const
  for (const [a, b, expected] of truthTable) {
    const result = simulate(design, { states: { ST1: a, ST2: b } })
    assert.equal(result.converged, true, `NAND(${a}, ${b}) should converge`)
    assert.equal(levelOf(result, 'U1', '3'), expected, `NAND(${a}, ${b})`)
    assert.equal(codesOf(result, 'contention').length, 0, `NAND(${a}, ${b}) must not contend`)
  }
})

test('a NAND with both inputs joined behaves as an inverter', () => {
  const design = inverterDesign()
  for (const [input, expected] of [
    ['0', '1'],
    ['1', '0'],
  ] as const) {
    const result = simulate(design, { states: { ST1: input } })
    assert.equal(result.converged, true)
    assert.equal(levelOf(result, 'U1', '3'), expected, `NOT(${input})`)
  }
})

test('two LOGICSTATEs on one net contend and resolve to X', () => {
  const design = conflictDesign()
  const result = simulate(design, { states: { ST1: '0', ST2: '1' } })
  const contention = codesOf(result, 'contention')
  assert.equal(contention.length, 1)
  const named = contention[0]?.net
  assert.ok(named, 'contention should name the offending net')
  const net = result.nets.find((entry) => entry.name === named)
  assert.ok(net, `net ${named} should be in the result`)
  assert.equal(net.level, 'X')
  assert.deepEqual(
    net.drivers.map((driver) => `${driver.ref}.${driver.pin}=${driver.level}`),
    ['ST1.1=0', 'ST2.1=1'],
  )

  const quiet = simulate(design, { states: { ST1: '0', ST2: '0' } })
  assert.equal(codesOf(quiet, 'contention').length, 0)
  assert.equal(quiet.nets[0]?.level, '0')
})

test('a floating gate input is diagnosed and drives the output to X', () => {
  const result = simulate(floatingDesign())
  const floating = codesOf(result, 'floating-input')
  assert.ok(floating.some((entry) => entry.ref === 'U1' && entry.pin === '1'))
  assert.ok(floating.some((entry) => entry.ref === 'U1' && entry.pin === '2'))
  assert.equal(levelOf(result, 'U1', '3'), 'X')
  assert.equal(result.converged, true)
})

test('a 74HC00 without supply rails is unpowered and outputs X', () => {
  const result = simulate(unpoweredDesign(), { states: { ST1: '1', ST2: '1' } })
  const unpowered = codesOf(result, 'unpowered-part')
  assert.equal(unpowered.length, 1)
  assert.equal(unpowered[0]?.ref, 'U1')
  assert.equal(levelOf(result, 'U1', '3'), 'X')
})

test('three inverters in a ring oscillate instead of settling', () => {
  const result = simulate(ringDesign())
  assert.equal(result.converged, false)
  assert.ok(result.iterations >= 2)
  assert.equal(codesOf(result, 'oscillation').length, 1)
  // The ring keeps a real 0/1 alternation; it must not have collapsed to X.
  for (const net of result.nets) {
    if (net.drivers.some((driver) => driver.ref === 'U1')) {
      assert.ok(net.level === '0' || net.level === '1', `net ${net.name} is ${net.level}`)
    }
  }
})

test('options.states overrides properties.logic', () => {
  const design = inverterDesign({ logic: '1' })
  const fromProperty = simulate(design)
  assert.equal(levelOf(fromProperty, 'U1', '3'), '0', 'properties.logic=1 should be used')

  const overridden = simulate(design, { states: { ST1: '0' } })
  assert.equal(levelOf(overridden, 'U1', '3'), '1', 'states should win over properties.logic')

  const fallback = simulate(inverterDesign())
  assert.equal(levelOf(fallback, 'U1', '3'), '1', 'a LOGICSTATE defaults to 0')
})

test('the same design and options simulate to the same result', () => {
  const design = nandInputsDesign()
  const first = simulate(design, { states: { ST1: '1', ST2: '0' } })
  const second = simulate(design, { states: { ST1: '1', ST2: '0' } })
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(first), JSON.stringify(second))
})

/** Walk plain JSON and reject values JSON cannot represent. */
function assertPlainJson(value: unknown, path: string): void {
  assert.ok(!(value instanceof Date), `${path} is a Date`)
  assert.ok(!(value instanceof Map), `${path} is a Map`)
  assert.ok(!(value instanceof Set), `${path} is a Set`)
  assert.notEqual(typeof value, 'function', `${path} is a function`)
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertPlainJson(entry, `${path}[${index}]`))
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) assertPlainJson(entry, `${path}.${key}`)
  }
}

test('the result is plain JSON', () => {
  const result = simulate(ringDesign())
  assertPlainJson(result, 'result')
  const parsed: unknown = JSON.parse(JSON.stringify(result))
  assert.deepEqual(parsed, result)
})

test('an empty sheet produces an empty converged result', () => {
  const result = simulate(createDesign())
  assert.equal(result.converged, true)
  assert.equal(result.iterations, 1)
  assert.deepEqual(result.nets, [])
  assert.deepEqual(result.parts, [])
  assert.deepEqual(result.diagnostics, [])
})

test('an NE555 is reported unsupported rather than silently floating', () => {
  const design = addPart(createDesign(), {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
  }).design
  const result = simulate(design)
  assert.deepEqual(
    codesOf(result, 'unsupported-part').map((entry) => `${entry.ref}.${entry.pin}`),
    ['U1.3', 'U1.7'],
  )
  assert.deepEqual(result.nets, [])
  assert.deepEqual(result.parts, [])
})

test('nets, drivers, parts and diagnostics come out sorted', () => {
  const result = simulate(nandInputsDesign(), { states: { ST1: '0', ST2: '0' } })

  const netNames = result.nets.map((entry) => entry.name)
  assert.deepEqual(netNames, [...netNames].sort(compareNatural))

  const refs = result.parts.map((entry) => entry.ref)
  assert.deepEqual(refs, [...refs].sort(compareNatural))

  const codes = result.diagnostics.map((entry) => entry.code)
  assert.deepEqual(codes, [...codes].sort())

  for (const net of result.nets) {
    const sorted = [...net.drivers].sort(
      (a, b) => compareNatural(a.ref, b.ref) || compareNatural(a.pin, b.pin),
    )
    assert.deepEqual(net.drivers, sorted)
  }
})

test('a result with no diagnostics and a stable net reports no X or Z', () => {
  const design = conflictDesign()
  const result = simulate(design, { states: { ST1: '1', ST2: '1' } })
  assert.equal(result.converged, true)
  assert.equal(result.diagnostics.length, 0)
  assert.equal(result.nets.length, 1)
  assert.equal(result.nets[0]?.level, '1')
})
