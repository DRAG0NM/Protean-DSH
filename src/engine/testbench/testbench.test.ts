import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addLabel,
  addPart,
  addWire,
  createDesign,
  DesignError,
  findPart,
  partPin,
  type Design,
  type Point,
} from '../index.ts'
import {
  formatTestbench,
  parseTestbench,
  runTestbench,
  serializeTestbench,
  type Testbench,
} from './index.ts'

/** Absolute position of a pin. */
function pinPoint(design: Design, ref: string, pin: string): Point {
  return partPin(findPart(design, ref), pin).at
}

/** Draw one orthogonal wire between two pins. */
function connect(
  design: Design,
  from: { ref: string; pin: string },
  to: { ref: string; pin: string },
): Design {
  return addWire(design, pinPoint(design, from.ref, from.pin), pinPoint(design, to.ref, to.pin))
    .design
}

/** One LOGICSTATE driving a labelled net `A`. */
function stimulusDesign(): Design {
  let design = addPart(createDesign(), {
    symbol: 'LOGICSTATE',
    at: { x: 200, y: 200 },
    ref: 'ST1',
  }).design
  design = addWire(design, { x: 200, y: 200 }, { x: 400, y: 200 }).design
  return addLabel(design, 'A', { x: 400, y: 200 })
}

/** Two LOGICSTATEs fighting over one labelled net `SHORT`. */
function contentionDesign(): Design {
  let design = addPart(createDesign(), {
    symbol: 'LOGICSTATE',
    at: { x: 200, y: 200 },
    ref: 'ST1',
  }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 400, y: 200 }, ref: 'ST2' }).design
  design = addWire(design, { x: 200, y: 200 }, { x: 400, y: 200 }).design
  return addLabel(design, 'SHORT', { x: 200, y: 200 })
}

/** A powered 74HC00 wired as an inverter: `ST1` -> gate 1 -> net `OUT`. */
function inverterDesign(): Design {
  let design = addPart(createDesign(), { symbol: '74HC00', at: { x: 500, y: 400 }, ref: 'U1' }).design
  const vcc = addPart(design, { symbol: 'PWR_VCC', at: { x: 700, y: 0 } })
  design = vcc.design
  const gnd = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 800 } })
  design = gnd.design
  design = connect(design, { ref: vcc.ref, pin: '1' }, { ref: 'U1', pin: '14' })
  design = connect(design, { ref: gnd.ref, pin: '1' }, { ref: 'U1', pin: '7' })
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 200, y: 100 }, ref: 'ST1' }).design
  design = connect(design, { ref: 'ST1', pin: '1' }, { ref: 'U1', pin: '1' })
  design = connect(design, { ref: 'U1', pin: '1' }, { ref: 'U1', pin: '2' })
  return addLabel(design, 'OUT', pinPoint(design, 'U1', '3'))
}

/** Call the parser and assert that it rejected the input with a DesignError. */
function expectParseError(input: string | object, message: RegExp): DesignError {
  try {
    parseTestbench(input)
  } catch (error) {
    assert.ok(error instanceof DesignError, `expected DesignError, got ${String(error)}`)
    assert.match(error.message, message)
    return error
  }
  assert.fail(`expected ${JSON.stringify(input)} to be rejected`)
}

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

test('parseTestbench accepts JSON text and plain objects', () => {
  const text = JSON.stringify({
    version: 1,
    cases: [{ name: 'main', states: { ST1: '1' }, expect: { OUT: '0' } }],
  })
  const fromText = parseTestbench(text)
  const fromObject = parseTestbench({
    version: 1,
    cases: [{ name: 'main', states: { ST1: '1' }, expect: { OUT: '0' } }],
  })
  assert.deepEqual(fromText, fromObject)
  assert.equal(fromText.version, 1)
  assert.equal(fromText.cases.length, 1)
  assert.equal(fromText.cases[0].name, 'main')
  assert.deepEqual(fromText.cases[0].states, { ST1: '1' })
  assert.deepEqual(fromText.cases[0].expect, { OUT: '0' })
})

test('parseTestbench returns canonical key order', () => {
  const parsed = parseTestbench({
    version: 1,
    cases: [
      {
        name: 'case',
        states: { ST10: '1', ST2: '0' },
        expect: { 'N$10': '1', A: 'X', 'N$2': '0' },
      },
    ],
  })
  assert.deepEqual(Object.keys(parsed.cases[0].expect), ['A', 'N$2', 'N$10'])
  assert.deepEqual(Object.keys(parsed.cases[0].states ?? {}), ['ST2', 'ST10'])
})

test('parseTestbench rejects a version other than 1', () => {
  const wrongNumber = expectParseError({ version: 2, cases: [] }, /expected version 1/)
  assert.equal(wrongNumber.path, 'version')
  expectParseError('{"version":"1","cases":[]}', /expected version 1/)
  expectParseError('{"cases":[]}', /expected version 1/)
})

test('parseTestbench rejects a malformed cases list', () => {
  expectParseError({ version: 1 }, /cases must be an array/)
  expectParseError({ version: 1, cases: 'none' }, /cases must be an array/)
  const notObject = expectParseError({ version: 1, cases: [7] }, /case must be an object/)
  assert.equal(notObject.path, 'cases[0]')
  const emptyName = expectParseError(
    { version: 1, cases: [{ name: '', expect: { A: '0' } }] },
    /name must be a non-empty string/,
  )
  assert.equal(emptyName.path, 'cases[0].name')
})

test('parseTestbench rejects duplicate case names', () => {
  const error = expectParseError(
    {
      version: 1,
      cases: [
        { name: 'same', expect: { A: '0' } },
        { name: 'same', expect: { A: '1' } },
      ],
    },
    /duplicate case name "same"/,
  )
  assert.equal(error.path, 'cases[1].name')
})

test('parseTestbench rejects a missing, non-object or empty expect map', () => {
  expectParseError({ version: 1, cases: [{ name: 'a' }] }, /expect must be an object/)
  expectParseError({ version: 1, cases: [{ name: 'a', expect: [] }] }, /expect must be an object/)
  const empty = expectParseError(
    { version: 1, cases: [{ name: 'a', expect: {} }] },
    /expect must list at least one net/,
  )
  assert.equal(empty.path, 'cases[0].expect')
})

test('parseTestbench rejects an unknown expected level and names its JSON path', () => {
  const error = expectParseError(
    { version: 1, cases: [{ name: 'a', expect: { OUT: 'high' } }] },
    /expected level must be 0, 1, X or Z/,
  )
  assert.equal(error.path, 'cases[0].expect.OUT')
  assert.match(error.message, /cases\[0\]\.expect\.OUT/)
  expectParseError({ version: 1, cases: [{ name: 'a', expect: { OUT: 1 } }] }, /expected level/)
})

test('parseTestbench rejects an invalid state level and names its JSON path', () => {
  const error = expectParseError(
    { version: 1, cases: [{ name: 'a', expect: { OUT: '0' }, states: { ST1: 'X' } }] },
    /state must be 0 or 1/,
  )
  assert.equal(error.path, 'cases[0].states.ST1')
  expectParseError(
    { version: 1, cases: [{ name: 'a', expect: { OUT: '0' }, states: ['0'] }] },
    /states must be an object/,
  )
})

test('parseTestbench rejects text that is not a testbench', () => {
  expectParseError('not json at all', /not valid JSON/)
  expectParseError('[]', /testbench must be an object/)
  expectParseError('null', /testbench must be an object/)
})

test('serializeTestbench writes canonical JSON with natural key order', () => {
  const testbench: Testbench = {
    version: 1,
    cases: [
      {
        name: 'main',
        states: { ST2: '1', ST1: '0' },
        expect: { 'N$10': '1', B: 'Z', A: '0', 'N$2': 'X' },
      },
    ],
  }
  assert.equal(
    serializeTestbench(testbench),
    [
      '{',
      '  "version": 1,',
      '  "cases": [',
      '    {',
      '      "name": "main",',
      '      "states": {',
      '        "ST1": "0",',
      '        "ST2": "1"',
      '      },',
      '      "expect": {',
      '        "A": "0",',
      '        "B": "Z",',
      '        "N$2": "X",',
      '        "N$10": "1"',
      '      }',
      '    }',
      '  ]',
      '}',
      '',
    ].join('\n'),
  )
})

test('serializeTestbench is independent of insertion order', () => {
  const ordered = serializeTestbench({
    version: 1,
    cases: [
      {
        name: 'case',
        states: { ST1: '0', ST2: '1' },
        expect: { A: '0', B: '1' },
      },
    ],
  })
  const shuffled = serializeTestbench({
    version: 1,
    cases: [
      {
        name: 'case',
        states: { ST2: '1', ST1: '0' },
        expect: { B: '1', A: '0' },
      },
    ],
  })
  assert.equal(shuffled, ordered)
})

test('serializeTestbench round-trips through parseTestbench byte for byte', () => {
  const text = serializeTestbench({
    version: 1,
    cases: [
      { name: 'low', expect: { A: '0' } },
      { name: 'high', states: { ST1: '1' }, expect: { A: '1' } },
    ],
  })
  assert.equal(serializeTestbench(parseTestbench(text)), text)
  assert.equal(serializeTestbench(parseTestbench(JSON.parse(text) as object)), text)
})

test('serializeTestbench handles an empty testbench', () => {
  const text = serializeTestbench({ version: 1, cases: [] })
  assert.equal(text, '{\n  "version": 1,\n  "cases": []\n}\n')
  assert.deepEqual(parseTestbench(text), { version: 1, cases: [] })
})

test('runTestbench passes when every expectation matches', () => {
  const result = runTestbench(stimulusDesign(), {
    version: 1,
    cases: [
      { name: 'default low', expect: { A: '0' } },
      { name: 'override high', states: { ST1: '1' }, expect: { A: '1' } },
    ],
  })
  assert.equal(result.ok, true)
  assert.equal(result.passed, 2)
  assert.equal(result.failed, 0)
  assert.deepEqual(
    result.cases.map((entry) => entry.name),
    ['default low', 'override high'],
  )
  for (const entry of result.cases) {
    assert.equal(entry.ok, true)
    assert.deepEqual(
      entry.expectations.map((expectation) => expectation.ok),
      [true],
    )
    assert.deepEqual(entry.diagnostics, [])
  }
})

test('runTestbench reports the expected and actual level of a mismatch', () => {
  const result = runTestbench(stimulusDesign(), {
    version: 1,
    cases: [{ name: 'wrong', expect: { A: '1' } }],
  })
  assert.equal(result.ok, false)
  assert.equal(result.passed, 0)
  assert.equal(result.failed, 1)
  assert.equal(result.cases[0].ok, false)
  assert.deepEqual(result.cases[0].expectations, [
    { net: 'A', expected: '1', actual: '0', ok: false },
  ])
})

test('runTestbench marks a net the design does not have as missing, not X', () => {
  const result = runTestbench(stimulusDesign(), {
    version: 1,
    cases: [{ name: 'ghost', expect: { GHOST: '1' } }],
  })
  const expectation = result.cases[0].expectations[0]
  assert.equal(expectation.actual, null)
  assert.notEqual(expectation.actual, 'X')
  assert.equal(expectation.ok, false)
  assert.equal(result.cases[0].ok, false)
  assert.equal(result.failed, 1)
})

test('runTestbench applies per-case states through the circuit', () => {
  const result = runTestbench(inverterDesign(), {
    version: 1,
    cases: [
      { name: 'input low', expect: { OUT: '1' } },
      { name: 'input high', states: { ST1: '1' }, expect: { OUT: '0' } },
    ],
  })
  assert.equal(result.ok, true)
  assert.equal(result.passed, 2)
  assert.equal(result.failed, 0)
  // The unconnected gates of the package are diagnosed; non-strict mode ignores
  // that, so this also covers "diagnostics alone do not fail a lenient run".
  for (const entry of result.cases) {
    assert.ok(entry.diagnostics.length > 0, `case ${entry.name} should expose diagnostics`)
  }
})

test('non-strict mode passes a case whose expectations all match despite diagnostics', () => {
  const result = runTestbench(contentionDesign(), {
    version: 1,
    cases: [{ name: 'short', states: { ST1: '0', ST2: '1' }, expect: { SHORT: 'X' } }],
  })
  assert.equal(result.ok, true)
  assert.equal(result.cases[0].ok, true)
  assert.deepEqual(result.cases[0].expectations, [
    { net: 'SHORT', expected: 'X', actual: 'X', ok: true },
  ])
  assert.deepEqual(
    result.cases[0].diagnostics.map((entry) => entry.code),
    ['contention'],
  )
})

test('strict mode fails a case with diagnostics even when every expectation matches', () => {
  const testbench: Testbench = {
    version: 1,
    cases: [{ name: 'short', states: { ST1: '0', ST2: '1' }, expect: { SHORT: 'X' } }],
  }
  const strict = runTestbench(contentionDesign(), testbench, { strict: true })
  assert.equal(strict.ok, false)
  assert.equal(strict.passed, 0)
  assert.equal(strict.failed, 1)
  assert.equal(strict.cases[0].ok, false)
  // strict only adds a failure cause: expectations are still filled and correct.
  assert.deepEqual(strict.cases[0].expectations, [
    { net: 'SHORT', expected: 'X', actual: 'X', ok: true },
  ])
  assert.equal(strict.cases[0].diagnostics[0]?.code, 'contention')

  const lenient = runTestbench(contentionDesign(), testbench)
  assert.equal(lenient.ok, true)
})

test('runTestbench succeeds with no cases', () => {
  const result = runTestbench(createDesign(), { version: 1, cases: [] })
  assert.deepEqual(result, { ok: true, passed: 0, failed: 0, cases: [] })
})

test('runTestbench is deterministic, plain JSON and orders expectations naturally', () => {
  const testbench: Testbench = {
    version: 1,
    cases: [
      {
        name: 'mixed',
        states: { ST1: '1' },
        expect: { 'N$10': '0', A: '1', GHOST: 'Z', 'N$2': '1' },
      },
    ],
  }
  const first = runTestbench(stimulusDesign(), testbench)
  const second = runTestbench(stimulusDesign(), testbench)
  assert.deepEqual(first, second)
  assert.equal(JSON.stringify(first), JSON.stringify(second))
  assert.deepEqual(
    first.cases[0].expectations.map((entry) => entry.net),
    ['A', 'GHOST', 'N$2', 'N$10'],
  )
  assertPlainJson(first, 'result')
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)
})

test('formatTestbench renders a real failing case with its diagnostic', () => {
  const result = runTestbench(contentionDesign(), {
    version: 1,
    cases: [{ name: 'short', states: { ST1: '0', ST2: '1' }, expect: { SHORT: '0' } }],
  })
  const text = formatTestbench(result)
  assert.match(text, /^testbench: 0 passed, 1 failed$/m)
  assert.match(text, /^failed short$/m)
  assert.match(text, /SHORT: expected 0, got X/)
  assert.match(text, /\[contention\] net SHORT/)
  assert.equal(formatTestbench(result), text, 'formatting must be deterministic')
})
