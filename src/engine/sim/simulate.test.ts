import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addPart,
  addWire,
  compareNatural,
  connectPins,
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

function poweredGate(symbol: string, outPin: string, inPins: string[]): Design {
  let design = createDesign()
  design = addPart(design, { symbol, at: { x: 500, y: 400 }, ref: 'U1' }).design
  const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 700, y: 0 } })
  design = vcc.design
  const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 800 } })
  design = gnd.design
  design = connectPins(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '14' }).design
  design = connectPins(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '7' }).design
  inPins.forEach((pin, idx) => {
    const target = pinPoint(design, 'U1', pin)
    const st = addPart(design, { symbol: 'LOGICSTATE', at: { x: 100, y: target.y }, ref: `ST${idx + 1}` })
    design = st.design
    design = connectPins(design, { ref: st.ref, pin: '1' }, { ref: 'U1', pin }).design
  })
  const outTarget = pinPoint(design, 'U1', outPin)
  const probe = addPart(design, { symbol: 'LOGICPROBE', at: { x: 100, y: outTarget.y }, ref: 'PR1' })
  design = probe.design
  design = connectPins(design, { ref: 'U1', pin: outPin }, { ref: probe.ref, pin: '1' }).design
  return design
}

function levelOfPin(result: SimResult, ref: string, pin: string): LogicLevel {
  const part = result.parts.find((entry) => entry.ref === ref)
  assert.ok(part, `part ${ref} not simulated`)
  const output = part.outputs.find((entry) => entry.pin === pin)
  assert.ok(output, `output ${ref}.${pin} not found`)
  return output.level
}

test('74HC02, 74HC04, 74HC08, 74HC32 and 74HC86 simulate their truth tables', () => {
  const inv = poweredGate('74HC04', '2', ['1'])
  assert.equal(levelOfPin(simulate(inv, { states: { ST1: '0' } }), 'U1', '2'), '1')
  assert.equal(levelOfPin(simulate(inv, { states: { ST1: '1' } }), 'U1', '2'), '0')

  const norGate = poweredGate('74HC02', '1', ['2', '3'])
  assert.equal(levelOfPin(simulate(norGate, { states: { ST1: '0', ST2: '0' } }), 'U1', '1'), '1')
  assert.equal(levelOfPin(simulate(norGate, { states: { ST1: '1', ST2: '0' } }), 'U1', '1'), '0')

  const andGate = poweredGate('74HC08', '3', ['1', '2'])
  assert.equal(levelOfPin(simulate(andGate, { states: { ST1: '1', ST2: '1' } }), 'U1', '3'), '1')
  assert.equal(levelOfPin(simulate(andGate, { states: { ST1: '1', ST2: '0' } }), 'U1', '3'), '0')

  const orGate = poweredGate('74HC32', '3', ['1', '2'])
  assert.equal(levelOfPin(simulate(orGate, { states: { ST1: '0', ST2: '0' } }), 'U1', '3'), '0')
  assert.equal(levelOfPin(simulate(orGate, { states: { ST1: '0', ST2: '1' } }), 'U1', '3'), '1')

  const xorGate = poweredGate('74HC86', '3', ['1', '2'])
  assert.equal(levelOfPin(simulate(xorGate, { states: { ST1: '1', ST2: '0' } }), 'U1', '3'), '1')
  assert.equal(levelOfPin(simulate(xorGate, { states: { ST1: '1', ST2: '1' } }), 'U1', '3'), '0')
})

/** A quad/hex package with its logic wired but no supply rails. */
function gateWithoutRails(symbol: string, outPin: string, inPins: string[]): Design {
  let design = createDesign()
  design = addPart(design, { symbol, at: { x: 500, y: 400 }, ref: 'U1' }).design
  inPins.forEach((pin, index) => {
    const target = pinPoint(design, 'U1', pin)
    const st = addPart(design, {
      symbol: 'LOGICSTATE',
      at: { x: 100, y: target.y },
      ref: `ST${index + 1}`,
    })
    design = st.design
    design = connectPins(design, { ref: st.ref, pin: '1' }, { ref: 'U1', pin }).design
  })
  const outTarget = pinPoint(design, 'U1', outPin)
  const probe = addPart(design, { symbol: 'LOGICPROBE', at: { x: 100, y: outTarget.y }, ref: 'PR1' })
  design = probe.design
  design = connectPins(design, { ref: 'U1', pin: outPin }, { ref: probe.ref, pin: '1' }).design
  return design
}

/** A powered package with only its output wired: every logic input floats. */
function gateWithFloatingInputs(symbol: string, outPin: string): Design {
  let design = createDesign()
  design = addPart(design, { symbol, at: { x: 500, y: 400 }, ref: 'U1' }).design
  const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 700, y: 0 } })
  design = vcc.design
  const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 800 } })
  design = gnd.design
  design = connectPins(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '14' }).design
  design = connectPins(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '7' }).design
  const outTarget = pinPoint(design, 'U1', outPin)
  const probe = addPart(design, { symbol: 'LOGICPROBE', at: { x: 100, y: outTarget.y }, ref: 'PR1' })
  design = probe.design
  design = connectPins(design, { ref: 'U1', pin: outPin }, { ref: probe.ref, pin: '1' }).design
  return design
}

/** The new combination packages, with the pin numbers their models use. */
const NEW_GATES: ReadonlyArray<readonly [string, string, readonly string[]]> = [
  ['74HC02', '1', ['2', '3']],
  ['74HC04', '2', ['1']],
  ['74HC08', '3', ['1', '2']],
  ['74HC32', '3', ['1', '2']],
  ['74HC86', '3', ['1', '2']],
]

test('the new combination packages drive X without supply rails', () => {
  for (const [symbol, outPin, inPins] of NEW_GATES) {
    const design = gateWithoutRails(symbol, outPin, [...inPins])
    const result = simulate(design, { states: { ST1: '1', ST2: '1' } })
    assert.equal(levelOfPin(result, 'U1', outPin), 'X', `${symbol} must drive X when unpowered`)
    const unpowered = codesOf(result, 'unpowered-part')
    assert.equal(unpowered.length, 1, `${symbol} must report exactly one unpowered part`)
    assert.equal(unpowered[0]?.ref, 'U1')
    assert.match(unpowered[0]?.message ?? '', /VCC pin 14/)
    assert.match(unpowered[0]?.message ?? '', /GND pin 7/)
  }
})

test('the new combination packages report floating inputs and drive X', () => {
  for (const [symbol, outPin, inPins] of NEW_GATES) {
    const result = simulate(gateWithFloatingInputs(symbol, outPin))
    const floating = codesOf(result, 'floating-input')
    for (const pin of inPins) {
      assert.ok(
        floating.some((entry) => entry.ref === 'U1' && entry.pin === pin),
        `${symbol} pin ${pin} should be reported floating`,
      )
    }
    assert.equal(levelOfPin(result, 'U1', outPin), 'X', `${symbol} must drive X for floating inputs`)
  }
})

/** The 74HC138 output pins in ~Y0..~Y7 order. */
const DECODER_PINS = ['15', '14', '13', '12', '11', '10', '9', '7'] as const

/**
 * A 74HC138 with all six inputs driven and, unless disabled, supply rails.
 * `omitInput` leaves one control pin unwired so it reads Z.
 */
function decoderDesign(options: { power?: boolean; omitInput?: string } = {}): Design {
  const power = options.power ?? true
  let design = createDesign({ sheet: { width: 1600, height: 1600 } })
  design = addPart(design, { symbol: '74HC138', at: { x: 600, y: 800 }, ref: 'U1' }).design
  if (power) {
    const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 1000, y: 150 } })
    design = vcc.design
    const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 150, y: 1350 } })
    design = gnd.design
    design = connectPins(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '16' }).design
    design = connectPins(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '8' }).design
  }
  const inputs: ReadonlyArray<readonly [string, string]> = [
    ['ST_A', '1'],
    ['ST_B', '2'],
    ['ST_C', '3'],
    ['ST_G2A', '4'],
    ['ST_G2B', '5'],
    ['ST_G1', '6'],
  ]
  for (const [ref, pin] of inputs) {
    if (ref === options.omitInput) continue
    const target = pinPoint(design, 'U1', pin)
    design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 150, y: target.y }, ref }).design
    design = connectPins(design, { ref, pin: '1' }, { ref: 'U1', pin }).design
  }
  return design
}

/** The enable levels a decoder needs, plus address bits A/B/C. */
function decoderStates(overrides: Record<string, '0' | '1'> = {}): Record<string, '0' | '1'> {
  return {
    ST_G1: '1',
    ST_G2A: '0',
    ST_G2B: '0',
    ST_A: '0',
    ST_B: '0',
    ST_C: '0',
    ...overrides,
  }
}

function decoderLevels(result: SimResult): LogicLevel[] {
  return DECODER_PINS.map((pin) => levelOfPin(result, 'U1', pin))
}

test('74HC138 decodes all eight addresses with active-low outputs', () => {
  const design = decoderDesign()
  for (let address = 0; address < 8; address += 1) {
    const states = decoderStates({
      ST_A: address & 1 ? '1' : '0',
      ST_B: address & 2 ? '1' : '0',
      ST_C: address & 4 ? '1' : '0',
    })
    const result = simulate(design, { states })
    assert.equal(result.converged, true, `address ${address} should converge`)
    assert.equal(codesOf(result, 'floating-input').length, 0)
    const expected = DECODER_PINS.map((_, index) => (index === address ? '0' : '1'))
    assert.deepEqual(decoderLevels(result), expected, `address ${address}`)
  }
})

test('74HC138 drives every output high when an enable input disables it', () => {
  const design = decoderDesign()
  for (const disable of [{ ST_G1: '0' }, { ST_G2A: '1' }, { ST_G2B: '1' }] as const) {
    // Address 5 would select ~Y5, so a stale decode would be visible.
    const states = decoderStates({ ST_A: '1', ST_B: '0', ST_C: '1', ...disable })
    const result = simulate(design, { states })
    assert.deepEqual(decoderLevels(result), ['1', '1', '1', '1', '1', '1', '1', '1'])
  }
})

test('74HC138 reads X for an unknown address or enable, and when unpowered', () => {
  const unknownAddress = simulate(decoderDesign({ omitInput: 'ST_A' }), {
    states: decoderStates({ ST_B: '1' }),
  })
  assert.deepEqual(decoderLevels(unknownAddress), ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'])
  assert.ok(
    codesOf(unknownAddress, 'floating-input').some(
      (entry) => entry.ref === 'U1' && entry.pin === '1',
    ),
  )

  const unknownEnable = simulate(decoderDesign({ omitInput: 'ST_G2A' }), {
    states: decoderStates(),
  })
  assert.deepEqual(decoderLevels(unknownEnable), ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'])

  const unpowered = simulate(decoderDesign({ power: false }), { states: decoderStates() })
  assert.deepEqual(decoderLevels(unpowered), ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X'])
  assert.equal(codesOf(unpowered, 'unpowered-part').length, 1)
  assert.equal(codesOf(unpowered, 'unpowered-part')[0]?.ref, 'U1')
})
