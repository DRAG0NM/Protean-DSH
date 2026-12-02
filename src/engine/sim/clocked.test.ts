import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addLabel,
  addPart,
  addWire,
  compareNatural,
  connectPoints,
  createDesign,
  findPart,
  partPin,
  type Design,
  type Point,
} from '../index.ts'
import { simulateClocked, type ClockedResult } from './clocked.ts'
import { not, type LogicLevel } from './logic.ts'

/** Absolute position of a pin. */
function pinPoint(design: Design, ref: string, pin: string): Point {
  return partPin(findPart(design, ref), pin).at
}

/** Draw one orthogonal wire. */
function wire(design: Design, a: Point, b: Point): Design {
  return addWire(design, a, b).design
}

/** Route one wire between two pins. */
function connect(
  design: Design,
  from: { ref: string; pin: string },
  to: { ref: string; pin: string },
): Design {
  return connectPoints(
    design,
    pinPoint(design, from.ref, from.pin),
    pinPoint(design, to.ref, to.pin),
  ).design
}

/**
 * A 74HC74 at a fixed position, its async inputs pulled high, and `Q`/`QN`
 * labels on the outputs of the first half. The output labels make the nets
 * exist even when nothing else is wired to them.
 *
 * Pass `power: false` to build the same circuit with the supply pins left
 * unconnected.
 */
function flipFlop(power: boolean): Design {
  let design = createDesign()
  design = addPart(design, { symbol: '74HC74', at: { x: 600, y: 400 }, ref: 'U1' }).design
  if (power) {
    design = addPart(design, { symbol: 'PWR_VCC', at: { x: 950, y: 100 }, ref: 'PWR1' }).design
    design = addPart(design, { symbol: 'PWR_GND', at: { x: 400, y: 850 }, ref: 'PWR2' }).design
    design = connect(design, { ref: 'PWR1', pin: '1' }, { ref: 'U1', pin: '14' })
    design = connect(design, { ref: 'PWR2', pin: '1' }, { ref: 'U1', pin: '7' })
  }
  design = addPart(design, {
    symbol: 'LOGICSTATE',
    at: { x: 150, y: 100 },
    ref: 'ST_CLR',
    properties: { logic: '1' },
  }).design
  design = connect(design, { ref: 'ST_CLR', pin: '1' }, { ref: 'U1', pin: '1' })
  design = addPart(design, {
    symbol: 'LOGICSTATE',
    at: { x: 150, y: 400 },
    ref: 'ST_PRE',
    properties: { logic: '1' },
  }).design
  design = connect(design, { ref: 'ST_PRE', pin: '1' }, { ref: 'U1', pin: '4' })
  design = addLabel(design, 'Q', pinPoint(design, 'U1', '5'))
  design = addLabel(design, 'QN', pinPoint(design, 'U1', '6'))
  return design
}

/** Drive the clock input (pin 3) from a alternating `CLOCK` symbol. */
function withClock(design: Design): Design {
  let next = addPart(design, { symbol: 'CLOCK', at: { x: 150, y: 300 }, ref: 'CK1' }).design
  next = connect(next, { ref: 'CK1', pin: '1' }, { ref: 'U1', pin: '3' })
  return addLabel(next, 'CK', pinPoint(next, 'CK1', '1'))
}

/** Drive the clock input (pin 3) from a static logic level instead. */
function withStaticClock(design: Design, level: '0' | '1'): Design {
  let next = addPart(design, {
    symbol: 'LOGICSTATE',
    at: { x: 150, y: 300 },
    ref: 'ST_CK',
    properties: { logic: level },
  }).design
  next = connect(next, { ref: 'ST_CK', pin: '1' }, { ref: 'U1', pin: '3' })
  return next
}

/** Drive the data input (pin 2) from a `LOGICSTATE`. */
function withData(design: Design): Design {
  let next = addPart(design, {
    symbol: 'LOGICSTATE',
    at: { x: 150, y: 200 },
    ref: 'ST_D',
    properties: { logic: '0' },
  }).design
  next = connect(next, { ref: 'ST_D', pin: '1' }, { ref: 'U1', pin: '2' })
  return next
}

/** Wire QN back to D: a toggle flip-flop, the clock divided by two. */
function withToggleFeedback(design: Design): Design {
  const qn = pinPoint(design, 'U1', '6')
  const d = pinPoint(design, 'U1', '2')
  const away = { x: 250, y: qn.y }
  let next = wire(design, qn, away)
  next = wire(next, away, { x: away.x, y: d.y })
  return wire(next, { x: away.x, y: d.y }, d)
}

/** The toggle flip-flop fixture: clock, async inputs high, QN wired to D. */
function toggleDesign(): Design {
  return withToggleFeedback(withClock(flipFlop(true)))
}

/** The data-capture fixture: clock, D from a LOGICSTATE. */
function captureDesign(): Design {
  return withData(withClock(flipFlop(true)))
}

/** Sampled net levels of one cycle, keyed by net name. */
function levelsAt(result: ClockedResult, cycle: number): Map<string, LogicLevel> {
  const sample = result.samples[cycle - 1]
  assert.ok(sample, `cycle ${cycle} was not sampled`)
  return new Map(sample.nets.map((net) => [net.name, net.level]))
}

/** Level of one net in one cycle. */
function levelAt(result: ClockedResult, cycle: number, name: string): LogicLevel {
  const level = levelsAt(result, cycle).get(name)
  assert.ok(level !== undefined, `net ${name} is missing at cycle ${cycle}`)
  return level
}

/** Level of one net across every sampled cycle. */
function sequence(result: ClockedResult, name: string): LogicLevel[] {
  return result.samples.map((sample) => {
    const net = sample.nets.find((entry) => entry.name === name)
    assert.ok(net, `net ${name} is missing at cycle ${sample.cycle}`)
    return net.level
  })
}

test('a flip-flop captures its data input on the rising edge', () => {
  const design = captureDesign()

  const high = simulateClocked(design, { cycles: 3, states: { ST_D: '1' } })
  assert.equal(high.settled, true)
  assert.deepEqual(sequence(high, 'Q'), ['1', '1', '1'])
  assert.deepEqual(sequence(high, 'QN'), ['0', '0', '0'])

  const low = simulateClocked(design, { cycles: 3, states: { ST_D: '0' } })
  assert.deepEqual(sequence(low, 'Q'), ['0', '0', '0'])
})

test('Q and QN are always complementary', () => {
  const result = simulateClocked(toggleDesign(), { cycles: 6 })
  for (let cycle = 1; cycle <= 6; cycle += 1) {
    assert.equal(levelAt(result, cycle, 'QN'), not(levelAt(result, cycle, 'Q')), `cycle ${cycle}`)
  }
})

test('a QN-to-D loop toggles once per edge: the clock divided by two', () => {
  const result = simulateClocked(toggleDesign(), { cycles: 6 })
  assert.equal(result.settled, true)
  assert.deepEqual(sequence(result, 'Q'), ['1', '0', '1', '0', '1', '0'])
  // Each level lasts one clock period, so the pattern repeats every two
  // cycles and the output frequency is half the clock frequency.
  assert.equal(levelAt(result, 1, 'Q'), levelAt(result, 3, 'Q'))
  assert.equal(levelAt(result, 2, 'Q'), levelAt(result, 4, 'Q'))
})

test('an active-low CLR forces Q to 0 and overrides the clock edge', () => {
  const design = toggleDesign()

  const cleared = simulateClocked(design, { cycles: 4, states: { ST_CLR: '0' } })
  assert.deepEqual(sequence(cleared, 'Q'), ['0', '0', '0', '0'])
  assert.deepEqual(sequence(cleared, 'QN'), ['1', '1', '1', '1'])

  const released = simulateClocked(design, { cycles: 4, states: { ST_CLR: '1' } })
  assert.deepEqual(sequence(released, 'Q'), ['1', '0', '1', '0'])
})

test('an active-low PRE forces Q to 1 and overrides the clock edge', () => {
  const design = captureDesign()

  const preset = simulateClocked(design, { cycles: 3, states: { ST_D: '0', ST_PRE: '0' } })
  assert.deepEqual(sequence(preset, 'Q'), ['1', '1', '1'])
  assert.deepEqual(sequence(preset, 'QN'), ['0', '0', '0'])

  const released = simulateClocked(design, { cycles: 3, states: { ST_D: '0', ST_PRE: '1' } })
  assert.deepEqual(sequence(released, 'Q'), ['0', '0', '0'])
})

test('asserting CLR and PRE at once leaves Q at X and reports it', () => {
  const result = simulateClocked(captureDesign(), {
    cycles: 2,
    states: { ST_D: '1', ST_CLR: '0', ST_PRE: '0' },
  })
  assert.deepEqual(sequence(result, 'Q'), ['X', 'X'])
  assert.deepEqual(sequence(result, 'QN'), ['X', 'X'])
  const contention = result.diagnostics.filter((entry) => entry.code === 'contention')
  assert.equal(contention.length, 1)
  assert.match(contention[0]?.message ?? '', /not a legal 74HC74/)
})

test('a clock input that never rises leaves the state unchanged', () => {
  for (const level of ['0', '1'] as const) {
    const design = withData(withStaticClock(flipFlop(true), level))
    const result = simulateClocked(design, { cycles: 4, states: { ST_D: '1' } })
    assert.equal(result.settled, true, `held clock at ${level}`)
    assert.deepEqual(sequence(result, 'Q'), ['0', '0', '0', '0'], `held clock at ${level}`)
  }
})

test('the same design simulates to the same result', () => {
  const first = simulateClocked(toggleDesign(), { cycles: 5 })
  const second = simulateClocked(toggleDesign(), { cycles: 5 })
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(first), JSON.stringify(second))
})

test('every sample is taken in the high clock phase with nets in order', () => {
  const result = simulateClocked(toggleDesign(), { cycles: 3 })
  for (const sample of result.samples) assert.equal(sample.clock, '1')
  const names = result.samples[0]?.nets.map((net) => net.name) ?? []
  assert.deepEqual(names, [...names].sort(compareNatural))
  assert.ok(names.includes('CK'), 'the clock net should be sampled')
  assert.ok(names.includes('Q'), 'the Q net should be sampled')
})

test('an empty sheet produces no nets and a settled run', () => {
  const result = simulateClocked(createDesign())
  assert.equal(result.settled, true)
  assert.equal(result.cycles, 8)
  assert.deepEqual(
    result.samples.map((sample) => sample.cycle),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  for (const sample of result.samples) assert.deepEqual(sample.nets, [])
  assert.deepEqual(result.diagnostics, [])
})

test('the cycles option controls how many cycles are sampled', () => {
  const result = simulateClocked(createDesign(), { cycles: 3 })
  assert.equal(result.cycles, 3)
  assert.deepEqual(
    result.samples.map((sample) => sample.cycle),
    [1, 2, 3],
  )
})

test('an NE555 output is reported unsupported rather than guessed at', () => {
  const design = addPart(createDesign(), {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
  }).design
  const result = simulateClocked(design, { cycles: 2 })
  assert.equal(result.settled, true)
  assert.deepEqual(
    result.diagnostics
      .filter((entry) => entry.code === 'unsupported-part')
      .map((entry) => `${entry.ref}.${entry.pin}`),
    ['U1.3', 'U1.7'],
  )
  assert.deepEqual(result.samples[0]?.nets, [])
})

test('a flip-flop without supply rails drives X and is reported unpowered', () => {
  const design = withData(withClock(flipFlop(false)))
  const result = simulateClocked(design, { cycles: 2, states: { ST_D: '1' } })
  assert.deepEqual(sequence(result, 'Q'), ['X', 'X'])
  assert.deepEqual(sequence(result, 'QN'), ['X', 'X'])
  assert.ok(
    result.diagnostics.some((entry) => entry.code === 'unpowered-part' && entry.ref === 'U1'),
    'the unpowered flip-flop should be reported',
  )
})

test('a combinational oscillator makes the clocked run report it is not settled', () => {
  // Three NAND inverters in a ring, copied from the combinational fixture.
  let design = addPart(createDesign(), {
    symbol: '74HC00',
    at: { x: 500, y: 400 },
    ref: 'U1',
  }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 700, y: 0 }, ref: 'PWR1' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 800 }, ref: 'PWR2' }).design
  design = connect(design, { ref: 'PWR1', pin: '1' }, { ref: 'U1', pin: '14' })
  design = connect(design, { ref: 'PWR2', pin: '1' }, { ref: 'U1', pin: '7' })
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

  const result = simulateClocked(design, { cycles: 2 })
  assert.equal(result.settled, false)
  assert.ok(
    result.diagnostics.some((entry) => entry.code === 'oscillation'),
    'the ring oscillator should be reported',
  )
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
  const result = simulateClocked(toggleDesign(), { cycles: 3 })
  assertPlainJson(result, 'result')
  const parsed: unknown = JSON.parse(JSON.stringify(result))
  assert.deepEqual(parsed, result)
})
