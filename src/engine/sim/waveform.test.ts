import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addLabel,
  addPart,
  addWire,
  connectPoints,
  createDesign,
  findPart,
  partPin,
  type Design,
  type Point,
} from '../index.ts'
import { simulateClocked } from './clocked.ts'
import { formatClocked, WAVEFORM_NET_LIMIT } from './waveform.ts'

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
 * A powered 74HC74 wired as a toggle flip-flop: clock on pin 3, QN back to D,
 * async inputs high, and labels on the clock and both outputs.
 */
function dividerDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: '74HC74', at: { x: 600, y: 400 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 950, y: 100 }, ref: 'PWR1' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 400, y: 850 }, ref: 'PWR2' }).design
  design = connect(design, { ref: 'PWR1', pin: '1' }, { ref: 'U1', pin: '14' })
  design = connect(design, { ref: 'PWR2', pin: '1' }, { ref: 'U1', pin: '7' })
  design = addPart(design, { symbol: 'CLOCK', at: { x: 150, y: 300 }, ref: 'CK1' }).design
  design = connect(design, { ref: 'CK1', pin: '1' }, { ref: 'U1', pin: '3' })
  design = addLabel(design, 'CK', pinPoint(design, 'CK1', '1'))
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

  const qn = pinPoint(design, 'U1', '6')
  const d = pinPoint(design, 'U1', '2')
  design = addLabel(design, 'QN', qn)
  design = addLabel(design, 'Q', pinPoint(design, 'U1', '5'))
  design = wire(design, qn, { x: 250, y: qn.y })
  design = wire(design, { x: 250, y: qn.y }, { x: 250, y: d.y })
  return wire(design, { x: 250, y: d.y }, d)
}

/** A sheet with `count` independent labelled stimulus nets and nothing else. */
function manyNetsDesign(count: number): Design {
  let design = createDesign()
  for (let index = 1; index <= count; index += 1) {
    const ref = `ST${index}`
    design = addPart(design, {
      symbol: 'LOGICSTATE',
      at: { x: 100 + index * 60, y: 100 },
      ref,
    }).design
    design = addLabel(design, `N${String(index).padStart(2, '0')}`, pinPoint(design, ref, '1'))
  }
  return design
}

test('a waveform has one row per cycle and a one-line summary', () => {
  const result = simulateClocked(dividerDesign(), { cycles: 4 })
  const text = formatClocked(result)
  const lines = text.split('\n')

  assert.equal(lines.length, 5, 'four cycles plus the summary line')
  assert.match(lines[0] ?? '', /^clock 1: /)
  assert.match(lines[3] ?? '', /^clock 4: /)
  assert.equal(lines[4], 'summary: settled=true cycles=4 diagnostics=0')

  // Every column is `NAME=X` with exactly one level character.
  for (const line of lines.slice(0, 4)) {
    const columns = (line.split(': ')[1] ?? '').split('  ')
    assert.ok(columns.length > 0, 'a row should have net columns')
    for (const column of columns) {
      assert.match(column, /^\S+=[01XZ]$/, `bad column ${JSON.stringify(column)}`)
    }
  }

  // The sampled clock is high after the edge and the divider alternates.
  assert.match(text, /CK=1/)
  assert.match(lines[0] ?? '', /Q=1/)
  assert.match(lines[1] ?? '', /Q=0/)
})

test('the waveform is stable for the same result', () => {
  const first = simulateClocked(dividerDesign(), { cycles: 3 })
  const second = simulateClocked(dividerDesign(), { cycles: 3 })
  const text = formatClocked(first)
  assert.equal(formatClocked(first), text, 'formatting twice must not change the text')
  assert.equal(formatClocked(second), text, 'the same design must format to the same text')
})

test('a wide sheet keeps the first nets and reports the omission', () => {
  assert.equal(WAVEFORM_NET_LIMIT, 12)
  const text = formatClocked(simulateClocked(manyNetsDesign(14), { cycles: 1 }))
  const lines = text.split('\n')
  assert.equal(lines.length, 2)

  const row = lines[0] ?? ''
  assert.match(row, /N01=0/)
  assert.match(row, /N12=0/)
  assert.doesNotMatch(row, /N13=/)
  assert.equal((row.split(': ')[1] ?? '').split('  ').length, WAVEFORM_NET_LIMIT)
  assert.match(lines[1] ?? '', /nets=14 shown=12 omitted=2$/)
})

test('an empty sheet still shows its cycle rows and a settled summary', () => {
  const text = formatClocked(simulateClocked(createDesign(), { cycles: 2 }))
  const lines = text.split('\n')
  assert.deepEqual(lines, [
    'clock 1:',
    'clock 2:',
    'summary: settled=true cycles=2 diagnostics=0',
  ])
})

test('levels other than 0 and 1 still occupy one character', () => {
  // CLR and PRE asserted together make Q undetermined, which must render as X.
  const result = simulateClocked(dividerDesign(), {
    cycles: 1,
    states: { ST_CLR: '0', ST_PRE: '0' },
  })
  const text = formatClocked(result)
  assert.match(text, /Q=X/)
  assert.match(text, /QN=X/)
  assert.match(text, /summary: settled=true cycles=1 diagnostics=1/)
})

test('the summary reports the diagnostic count', () => {
  const design = addPart(createDesign(), {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
  }).design
  const text = formatClocked(simulateClocked(design, { cycles: 1 }))
  assert.equal(text.split('\n').length, 2)
  assert.match(text, /summary: settled=true cycles=1 diagnostics=2/)
})
