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
import { sequentialModelForSymbol } from './models.ts'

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

test('the sequential table describes both halves of a 74HC74', () => {
  const model = sequentialModelForSymbol('74hc74')
  assert.ok(model, '74HC74 should be in the sequential table')
  assert.equal(model.kind, 'flipflops')
  assert.equal(model.symbol, '74HC74')
  if (model.kind !== 'flipflops') return
  assert.deepEqual(model.units, [
    { clock: '3', data: '2', clear: '1', preset: '4', q: '5', qn: '6' },
    { clock: '11', data: '12', clear: '13', preset: '10', q: '9', qn: '8' },
  ])
  assert.deepEqual(model.power, { vcc: '14', gnd: '7' })
})

test('both halves of one 74HC74 are driven from the sequential table', () => {
  let design = withToggleFeedback(withClock(flipFlop(true)))

  // Second half: its own clock source, CLR/PRE tied high, QN2 looped to D2.
  design = addPart(design, { symbol: 'CLOCK', at: { x: 950, y: 400 }, ref: 'CK2' }).design
  design = wire(design, { x: 950, y: 400 }, { x: 800, y: 400 })
  design = wire(design, { x: 950, y: 100 }, { x: 1000, y: 100 })
  design = wire(design, { x: 1000, y: 100 }, { x: 1000, y: 200 })
  design = wire(design, { x: 1000, y: 200 }, { x: 800, y: 200 })
  design = wire(design, { x: 1000, y: 200 }, { x: 1000, y: 500 })
  design = wire(design, { x: 1000, y: 500 }, { x: 800, y: 500 })
  design = wire(design, { x: 800, y: 700 }, { x: 1050, y: 700 })
  design = wire(design, { x: 1050, y: 700 }, { x: 1050, y: 300 })
  design = wire(design, { x: 1050, y: 300 }, { x: 800, y: 300 })
  design = addLabel(design, 'Q2', { x: 800, y: 600 })

  const result = simulateClocked(design, { cycles: 4 })
  assert.equal(result.settled, true)
  assert.deepEqual(sequence(result, 'Q'), ['1', '0', '1', '0'])
  assert.deepEqual(sequence(result, 'Q2'), ['1', '0', '1', '0'])
})

/** A toggle flip-flop whose D input is a 74HC86 XOR of QN and a low stimulus. */
function gatedToggle(xorPowered: boolean): Design {
  // 74HC74 at (600, 400): QN is pin 6 at (400, 600), D is pin 2 at (400, 200).
  let design = withClock(flipFlop(true))
  // 74HC86 at (900, 1400): gate 1 is pins 1..3 at x 700, rows 1100..1300.
  design = addPart(design, { symbol: '74HC86', at: { x: 900, y: 1400 }, ref: 'U2' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 600, y: 1200 }, ref: 'ST_Z' }).design

  // QN -> XOR input 1A.
  design = wire(design, { x: 400, y: 600 }, { x: 370, y: 600 })
  design = wire(design, { x: 370, y: 600 }, { x: 370, y: 1100 })
  design = wire(design, { x: 370, y: 1100 }, { x: 700, y: 1100 })
  // A low stimulus -> XOR input 1B, so the gate copies QN to D.
  design = wire(design, { x: 600, y: 1200 }, { x: 700, y: 1200 })
  // XOR output -> D.
  design = wire(design, { x: 700, y: 1300 }, { x: 250, y: 1300 })
  design = wire(design, { x: 250, y: 1300 }, { x: 250, y: 200 })
  design = wire(design, { x: 250, y: 200 }, { x: 400, y: 200 })

  if (xorPowered) {
    design = addPart(design, { symbol: 'PWR_VCC', at: { x: 1250, y: 100 }, ref: 'PWR3' }).design
    design = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 1850 }, ref: 'PWR4' }).design
    design = wire(design, { x: 1250, y: 100 }, { x: 1250, y: 1100 })
    design = wire(design, { x: 1250, y: 1100 }, { x: 1100, y: 1100 })
    design = wire(design, { x: 300, y: 1850 }, { x: 300, y: 1700 })
    design = wire(design, { x: 300, y: 1700 }, { x: 700, y: 1700 })
  }
  return design
}

test('a powered combinational gate in the clock feedback works every phase', () => {
  const result = simulateClocked(gatedToggle(true), { cycles: 4 })
  assert.equal(result.settled, true)
  assert.deepEqual(sequence(result, 'Q'), ['1', '0', '1', '0'])
  assert.equal(
    result.diagnostics.filter((entry) => entry.code === 'unpowered-part').length,
    0,
    'a powered gate must not be reported',
  )
})

test('an unpowered gate in the clock feedback leaves Q unknown and is reported', () => {
  const result = simulateClocked(gatedToggle(false), { cycles: 2 })
  assert.deepEqual(sequence(result, 'Q'), ['X', 'X'])
  assert.deepEqual(sequence(result, 'QN'), ['X', 'X'])
  assert.ok(
    result.diagnostics.some((entry) => entry.code === 'unpowered-part' && entry.ref === 'U2'),
    'the unpowered gate must be reported',
  )
})

/**
 * A 74HC161 at (700, 800), all controls driven, outputs labelled RCO/QA..QD.
 * Leave one input out with `omitInput` to make it float and read Z.
 */
function counter161Design(options: { power?: boolean; omitInput?: string } = {}): Design {
  const power = options.power ?? true
  let design = createDesign({ sheet: { width: 1600, height: 1600 } })
  design = addPart(design, { symbol: '74HC161', at: { x: 700, y: 800 }, ref: 'U1' }).design
  if (power) {
    const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 1100, y: 200 } })
    design = vcc.design
    const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 400, y: 1300 } })
    design = gnd.design
    design = connect(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '16' })
    design = connect(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '8' })
  }
  const left: ReadonlyArray<readonly [string, string]> = [
    ['ST_CLR', '1'],
    ['ST_A', '3'],
    ['ST_B', '4'],
    ['ST_C', '5'],
    ['ST_D', '6'],
    ['ST_ENP', '7'],
  ]
  for (const [ref, pin] of left) {
    if (ref === options.omitInput) continue
    const target = pinPoint(design, 'U1', pin)
    design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: target.y }, ref }).design
    design = connect(design, { ref, pin: '1' }, { ref: 'U1', pin })
  }
  design = addPart(design, { symbol: 'CLOCK', at: { x: 200, y: 550 }, ref: 'CK1' }).design
  design = connect(design, { ref: 'CK1', pin: '1' }, { ref: 'U1', pin: '2' })
  const right: ReadonlyArray<readonly [string, string]> = [
    ['ST_ENT', '10'],
    ['ST_LOAD', '9'],
  ]
  for (const [ref, pin] of right) {
    if (ref === options.omitInput) continue
    const target = pinPoint(design, 'U1', pin)
    design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 1100, y: target.y }, ref }).design
    design = connect(design, { ref, pin: '1' }, { ref: 'U1', pin })
  }
  const outputs: ReadonlyArray<readonly [string, string]> = [
    ['RCO', '15'],
    ['QA', '14'],
    ['QB', '13'],
    ['QC', '12'],
    ['QD', '11'],
  ]
  for (const [net, pin] of outputs) {
    design = addLabel(design, net, pinPoint(design, 'U1', pin))
  }
  return design
}

/** The control levels a counting 74HC161 needs, plus a load value. */
function counter161States(overrides: Record<string, '0' | '1'> = {}): Record<string, '0' | '1'> {
  return {
    ST_CLR: '1',
    ST_LOAD: '1',
    ST_ENP: '1',
    ST_ENT: '1',
    ST_A: '0',
    ST_B: '0',
    ST_C: '0',
    ST_D: '0',
    ...overrides,
  }
}

/** The count as an integer, or `null` when any output bit is not 0/1. */
function countAt(result: ClockedResult, cycle: number): number | null {
  const bits = ['QA', 'QB', 'QC', 'QD'].map((name) => levelAt(result, cycle, name))
  if (bits.some((bit) => bit !== '0' && bit !== '1')) return null
  return bits.reduce<number>((value, bit, index) => value + (bit === '1' ? 1 << index : 0), 0)
}

test('74HC161 counts on rising edges and wraps modulo 16', () => {
  const result = simulateClocked(counter161Design(), {
    cycles: 17,
    states: counter161States(),
  })
  assert.equal(result.settled, true)
  assert.deepEqual(
    Array.from({ length: 17 }, (_, index) => countAt(result, index + 1)),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0, 1],
  )
  // RCO is high exactly at count 15 while ENT enables the carry.
  assert.equal(levelAt(result, 14, 'RCO'), '0')
  assert.equal(levelAt(result, 15, 'RCO'), '1')
  assert.equal(levelAt(result, 16, 'RCO'), '0')
})

test('74HC161 asynchronously clears to zero and overrides the count', () => {
  const result = simulateClocked(counter161Design(), {
    cycles: 3,
    states: counter161States({ ST_CLR: '0' }),
  })
  for (let cycle = 1; cycle <= 3; cycle += 1) {
    assert.equal(countAt(result, cycle), 0)
    assert.equal(levelAt(result, cycle, 'RCO'), '0')
  }
})

test('74HC161 loads A-D synchronously when ~LOAD is low', () => {
  // 1010 on A-D: QA=0, QB=1, QC=0, QD=1. The count would be 1, 2, ... if the
  // synchronous load did not win over counting.
  const result = simulateClocked(counter161Design(), {
    cycles: 2,
    states: counter161States({ ST_LOAD: '0', ST_A: '0', ST_B: '1', ST_C: '0', ST_D: '1' }),
  })
  assert.deepEqual(sequence(result, 'QA'), ['0', '0'])
  assert.deepEqual(sequence(result, 'QB'), ['1', '1'])
  assert.deepEqual(sequence(result, 'QC'), ['0', '0'])
  assert.deepEqual(sequence(result, 'QD'), ['1', '1'])
  assert.equal(countAt(result, 2), 10)
})

test('74HC161 holds the count when ENP or ENT is low', () => {
  for (const held of ['ST_ENP', 'ST_ENT'] as const) {
    const result = simulateClocked(counter161Design(), {
      cycles: 3,
      states: counter161States({ [held]: '0' }),
    })
    for (let cycle = 1; cycle <= 3; cycle += 1) assert.equal(countAt(result, cycle), 0)
  }
})

test('74HC161 reads X for an undecided enable and when unpowered', () => {
  const unknown = simulateClocked(counter161Design({ omitInput: 'ST_ENT' }), {
    cycles: 1,
    states: counter161States(),
  })
  for (const name of ['QA', 'QB', 'QC', 'QD', 'RCO']) {
    assert.equal(levelAt(unknown, 1, name), 'X', `${name} must be X`)
  }

  const unpowered = simulateClocked(counter161Design({ power: false }), {
    cycles: 2,
    states: counter161States(),
  })
  for (const name of ['QA', 'QB', 'QC', 'QD', 'RCO']) {
    assert.deepEqual(sequence(unpowered, name), ['X', 'X'], `${name} must be X`)
  }
  assert.ok(
    unpowered.diagnostics.some((entry) => entry.code === 'unpowered-part' && entry.ref === 'U1'),
  )
})

/**
 * A 74HC595 at (700, 800), outputs labelled QA..QH and QH'. `clocks` decides
 * whether RCLK is a second clock (shift and latch together) or held low.
 */
function shift595Design(
  options: { power?: boolean; clocks?: 'both' | 'shiftOnly'; omitInput?: string } = {},
): Design {
  const power = options.power ?? true
  const clocks = options.clocks ?? 'shiftOnly'
  let design = createDesign({ sheet: { width: 1600, height: 1600 } })
  design = addPart(design, { symbol: '74HC595', at: { x: 700, y: 800 }, ref: 'U1' }).design
  if (power) {
    const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 1100, y: 200 } })
    design = vcc.design
    const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 400, y: 1300 } })
    design = gnd.design
    design = connect(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '16' })
    design = connect(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '8' })
  }
  const states: ReadonlyArray<readonly [string, string, '0' | '1']> = [
    ['ST_SER', '14', '0'],
    ['ST_OE', '13', '0'],
    ['ST_RCLK', '12', '0'],
    ['ST_SRCLR', '10', '1'],
  ]
  for (const [ref, pin, level] of states) {
    if (ref === options.omitInput) continue
    if (ref === 'ST_RCLK' && clocks === 'both') continue
    const target = pinPoint(design, 'U1', pin)
    design = addPart(design, {
      symbol: 'LOGICSTATE',
      at: { x: 1100, y: target.y },
      ref,
      properties: { logic: level },
    }).design
    design = connect(design, { ref, pin: '1' }, { ref: 'U1', pin })
  }
  design = addPart(design, { symbol: 'CLOCK', at: { x: 1100, y: 950 }, ref: 'CK1' }).design
  design = connect(design, { ref: 'CK1', pin: '1' }, { ref: 'U1', pin: '11' })
  if (clocks === 'both') {
    design = addPart(design, { symbol: 'CLOCK', at: { x: 1100, y: 850 }, ref: 'CK2' }).design
    design = connect(design, { ref: 'CK2', pin: '1' }, { ref: 'U1', pin: '12' })
  }
  const outputs: ReadonlyArray<readonly [string, string]> = [
    ['QB', '1'],
    ['QC', '2'],
    ['QD', '3'],
    ['QE', '4'],
    ['QF', '5'],
    ['QG', '6'],
    ['QH', '7'],
    ['QA', '15'],
    ["QH'", '9'],
  ]
  for (const [net, pin] of outputs) {
    design = addLabel(design, net, pinPoint(design, 'U1', pin))
  }
  return design
}

/** The control levels a 74HC595 needs. */
function shift595States(overrides: Record<string, '0' | '1'> = {}): Record<string, '0' | '1'> {
  return {
    ST_SER: '0',
    ST_OE: '0',
    ST_RCLK: '0',
    ST_SRCLR: '1',
    ...overrides,
  }
}

test('74HC595 shifts SER into QH-prime on each SRCLK edge', () => {
  const result = simulateClocked(shift595Design(), {
    cycles: 9,
    states: shift595States({ ST_SER: '1' }),
  })
  assert.equal(result.settled, true)
  // One bit enters per edge, so QH' is low for the first seven cycles and
  // reflects the first high bit from the eighth edge on.
  assert.deepEqual(sequence(result, "QH'"), ['0', '0', '0', '0', '0', '0', '0', '1', '1'])
  // RCLK never rises, so the output latch keeps its power-on zeroes.
  for (const name of ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH']) {
    assert.deepEqual(sequence(result, name), ['0', '0', '0', '0', '0', '0', '0', '0', '0'])
  }
})

test('74HC595 latches the shift register into QA-QH on RCLK', () => {
  const result = simulateClocked(shift595Design({ clocks: 'both' }), {
    cycles: 8,
    states: shift595States({ ST_SER: '1' }),
  })
  // QA fills first, QH last: the latch follows the shift register every edge.
  assert.deepEqual(sequence(result, 'QA'), ['1', '1', '1', '1', '1', '1', '1', '1'])
  assert.deepEqual(sequence(result, 'QB'), ['0', '1', '1', '1', '1', '1', '1', '1'])
  assert.deepEqual(sequence(result, 'QH'), ['0', '0', '0', '0', '0', '0', '0', '1'])
})

test('74HC595 puts QA-QH in Z when ~OE is high, without stopping the shift', () => {
  const result = simulateClocked(shift595Design({ clocks: 'both' }), {
    cycles: 3,
    states: shift595States({ ST_SER: '1', ST_OE: '1' }),
  })
  for (const name of ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH']) {
    assert.deepEqual(sequence(result, name), ['Z', 'Z', 'Z'], `${name} must be high impedance`)
  }
  assert.deepEqual(sequence(result, "QH'"), ['0', '0', '0'])
})

test('74HC595 reads X for an unknown ~OE and when unpowered', () => {
  const unknown = simulateClocked(shift595Design({ omitInput: 'ST_OE' }), { cycles: 1 })
  for (const name of ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH']) {
    assert.equal(levelAt(unknown, 1, name), 'X', `${name} must be X`)
  }

  const unpowered = simulateClocked(shift595Design({ power: false }), { cycles: 2 })
  for (const name of ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH', "QH'"]) {
    assert.deepEqual(sequence(unpowered, name), ['X', 'X'], `${name} must be X`)
  }
  assert.ok(
    unpowered.diagnostics.some((entry) => entry.code === 'unpowered-part' && entry.ref === 'U1'),
  )
})

test('74HC595 asynchronously clears the shift register with ~SRCLR low', () => {
  const result = simulateClocked(shift595Design({ clocks: 'both' }), {
    cycles: 2,
    states: shift595States({ ST_SER: '1', ST_SRCLR: '0' }),
  })
  assert.deepEqual(sequence(result, "QH'"), ['0', '0'])
  for (const name of ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH']) {
    assert.deepEqual(sequence(result, name), ['0', '0'], `${name} must stay cleared`)
  }
})

test('the sequential table exposes the counter and shift-register machines', () => {
  const counter = sequentialModelForSymbol('74hc161')
  assert.ok(counter)
  assert.equal(counter.kind, 'machine')
  assert.equal(counter.symbol, '74HC161')
  assert.deepEqual(counter.inputs, ['1', '2', '3', '4', '5', '6', '7', '10', '9'])
  assert.deepEqual(counter.outputs, ['15', '14', '13', '12', '11'])
  assert.deepEqual(counter.power, { vcc: '16', gnd: '8' })

  const shift = sequentialModelForSymbol('74hc595')
  assert.ok(shift)
  assert.equal(shift.kind, 'machine')
  assert.equal(shift.symbol, '74HC595')
  assert.deepEqual(shift.inputs, ['14', '13', '12', '11', '10'])
  assert.deepEqual(shift.outputs, ['1', '2', '3', '4', '5', '6', '7', '15', '9'])
  assert.deepEqual(shift.power, { vcc: '16', gnd: '8' })
})
