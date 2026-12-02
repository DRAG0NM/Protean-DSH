import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addLabel,
  addPart,
  addWire,
  connectPins,
  createDesign,
  deriveNetlist,
  type Design,
} from '../index.ts'
import { dividerDesign } from '../../testing.ts'
import {
  REVIEW_RULES,
  reviewDesign,
  type ReviewFinding,
  type ReviewRule,
} from './index.ts'

function findingsOf(findings: ReviewFinding[], rule: ReviewRule): ReviewFinding[] {
  return findings.filter((finding) => finding.rule === rule)
}

const documentedSeverity = new Map(REVIEW_RULES.map((entry) => [entry.rule, entry.severity]))

function assertDocumented(findings: ReviewFinding[]): void {
  for (const finding of findings) {
    assert.equal(
      documentedSeverity.get(finding.rule),
      finding.severity,
      `undocumented or mis-levelled rule ${finding.rule}`,
    )
  }
}

/** An NE555 on VCC and GND rails, optionally with a capacitor between the rails. */
function ne555OnRails(options: { cap?: boolean } = {}): Design {
  let design = createDesign()
  design = addPart(design, {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
    value: 'LM555',
  }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 600, y: 50 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 200, y: 50 } }).design
  design = addWire(design, { x: 600, y: 50 }, { x: 600, y: 150 }).design
  design = addWire(design, { x: 200, y: 50 }, { x: 200, y: 150 }).design
  if (options.cap) {
    // Rotated horizontal, so its pins land at (380,150) and (420,150), inline
    // between the ground pin at (200,150) and the supply pin at (600,150).
    design = addPart(design, {
      symbol: 'C',
      at: { x: 400, y: 150 },
      rotation: 90,
      ref: 'C1',
      value: '100n',
    }).design
    design = addWire(design, { x: 200, y: 150 }, { x: 380, y: 150 }).design
    design = addWire(design, { x: 420, y: 150 }, { x: 600, y: 150 }).design
  }
  return design
}

/** An LED across the rails, with an optional resistor in series or in parallel. */
function ledOnRails(variant: 'bare' | 'series' | 'shunt'): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'LED', at: { x: 300, y: 300 }, ref: 'D1', value: 'red' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 300, y: 150 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 450 } }).design
  if (variant === 'series') {
    design = addPart(design, { symbol: 'R', at: { x: 300, y: 220 }, ref: 'R1', value: '330' }).design
    design = addWire(design, { x: 300, y: 150 }, { x: 300, y: 200 }).design
    design = addWire(design, { x: 300, y: 240 }, { x: 300, y: 280 }).design
  } else {
    design = addWire(design, { x: 300, y: 150 }, { x: 300, y: 280 }).design
  }
  design = addWire(design, { x: 300, y: 320 }, { x: 300, y: 450 }).design
  if (variant === 'shunt') {
    design = addPart(design, {
      symbol: 'R',
      at: { x: 400, y: 300 },
      rotation: 90,
      ref: 'R1',
      value: '330',
    }).design
    design = addWire(design, { x: 300, y: 280 }, { x: 300, y: 300 }).design
    design = addWire(design, { x: 300, y: 300 }, { x: 380, y: 300 }).design
    design = addWire(design, { x: 420, y: 300 }, { x: 420, y: 320 }).design
    design = addWire(design, { x: 420, y: 320 }, { x: 300, y: 320 }).design
  }
  return design
}

/** An NE555 whose TRIG input is either left on a stub wire or tied to a resistor. */
function ne555WithInput(options: { stub?: boolean } = {}): Design {
  let design = createDesign()
  design = addPart(design, {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
    value: 'LM555',
  }).design
  if (options.stub) {
    design = addWire(design, { x: 200, y: 250 }, { x: 100, y: 250 }).design
  } else {
    design = addPart(design, { symbol: 'R', at: { x: 100, y: 170 }, ref: 'R1', value: '10k' }).design
    design = connectPins(design, { ref: 'U1', pin: '2' }, { ref: 'R1', pin: '2' }).design
  }
  return design
}

function bareNe555(): Design {
  let design = createDesign()
  design = addPart(design, {
    symbol: 'NE555',
    at: { x: 400, y: 300 },
    ref: 'U1',
    value: 'LM555',
  }).design
  return design
}

/** Three resistors sharing one unlabeled net. */
function unlabeledNet(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 200, y: 100 }, ref: 'R2', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 300, y: 100 }, ref: 'R3', value: '1k' }).design
  design = addWire(design, { x: 100, y: 80 }, { x: 200, y: 80 }).design
  design = addWire(design, { x: 200, y: 80 }, { x: 300, y: 80 }).design
  return design
}

function valuelessResistor(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, ref: 'R1' }).design
  return design
}

test('an empty sheet reviews clean', () => {
  const review = reviewDesign(createDesign())
  assert.deepEqual(review.findings, [])
  assert.deepEqual(review.summary, {
    total: 0,
    warnings: 0,
    infos: 0,
    byRule: [],
    parts: 0,
    nets: 0,
  })
})

test('a divider reviews clean', () => {
  const review = reviewDesign(dividerDesign())
  assert.deepEqual(review.findings, [])
  assert.deepEqual(review.summary, {
    total: 0,
    warnings: 0,
    infos: 0,
    byRule: [],
    parts: 4,
    nets: 3,
  })
  assert.deepEqual(JSON.parse(JSON.stringify(review)), review)
})

test('an IC supply pin without a nearby capacitor is reported', () => {
  const review = reviewDesign(ne555OnRails())
  const found = findingsOf(review.findings, 'ic-without-decoupling')
  assert.equal(found.length, 2)
  assert.ok(found.every((finding) => finding.severity === 'warning'))
  assert.ok(found.every((finding) => finding.refs.length === 1 && finding.refs[0] === 'U1'))
  assert.ok(found.some((finding) => finding.message.includes('VCC')))
  assert.ok(found.some((finding) => finding.message.includes('GND')))
  assertDocumented(review.findings)
})

test('a capacitor bridging the rails clears the decoupling rule', () => {
  const review = reviewDesign(ne555OnRails({ cap: true }))
  assert.equal(findingsOf(review.findings, 'ic-without-decoupling').length, 0)
  assertDocumented(review.findings)
})

test('the decoupling radius is configurable', () => {
  const tight = reviewDesign(ne555OnRails({ cap: true }), { decouplingRadius: 100 })
  assert.equal(findingsOf(tight.findings, 'ic-without-decoupling').length, 2)
})

test('an LED directly across the rails is reported', () => {
  const review = reviewDesign(ledOnRails('bare'))
  const found = findingsOf(review.findings, 'led-without-series-resistor')
  assert.equal(found.length, 1)
  assert.equal(found[0]?.severity, 'warning')
  assert.deepEqual(found[0]?.refs, ['D1'])
  assert.match(found[0]?.message ?? '', /series resistor/)
  assertDocumented(review.findings)
})

test('a series resistor clears the LED rule', () => {
  const review = reviewDesign(ledOnRails('series'))
  assert.equal(findingsOf(review.findings, 'led-without-series-resistor').length, 0)
})

test('a resistor in parallel with the LED is not a current limiter', () => {
  const review = reviewDesign(ledOnRails('shunt'))
  assert.equal(findingsOf(review.findings, 'led-without-series-resistor').length, 1)
})

test('an input pin alone on its net is reported as floating', () => {
  const review = reviewDesign(ne555WithInput({ stub: true }))
  const found = findingsOf(review.findings, 'floating-input')
  assert.equal(found.length, 1)
  assert.equal(found[0]?.severity, 'warning')
  assert.deepEqual(found[0]?.refs, ['U1'])
  assert.match(found[0]?.message ?? '', /floating input/)
  assert.match(found[0]?.message ?? '', /pin 2/)
  assertDocumented(review.findings)
})

test('an input pin sharing its net is not reported as floating', () => {
  const review = reviewDesign(ne555WithInput())
  assert.equal(findingsOf(review.findings, 'floating-input').length, 0)
})

test('unconnected IC signal pins are listed as unused', () => {
  const review = reviewDesign(bareNe555())
  const found = findingsOf(review.findings, 'unused-ic-pin')
  assert.equal(found.length, 6)
  assert.ok(found.every((finding) => finding.severity === 'info'))
  assert.ok(found.every((finding) => finding.refs[0] === 'U1'))
  assert.equal(review.summary.warnings, 0)
  assertDocumented(review.findings)
})

test('a connected IC pin is no longer listed as unused', () => {
  const review = reviewDesign(ne555WithInput())
  const found = findingsOf(review.findings, 'unused-ic-pin')
  assert.equal(found.length, 5)
  assert.ok(!found.some((finding) => finding.message.includes('pin 2 ')))
})

test('passive-only parts are ignored by the IC rules', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, value: '1k' }).design
  const review = reviewDesign(design)
  assert.equal(findingsOf(review.findings, 'unused-ic-pin').length, 0)
  assert.equal(findingsOf(review.findings, 'floating-input').length, 0)
  assert.equal(findingsOf(review.findings, 'ic-without-decoupling').length, 0)
})

test('a multi-pin net with no label is reported', () => {
  const review = reviewDesign(unlabeledNet())
  const found = findingsOf(review.findings, 'net-without-label')
  assert.equal(found.length, 1)
  assert.equal(found[0]?.severity, 'info')
  assert.deepEqual(found[0]?.refs, ['R1', 'R2', 'R3'])
  assert.match(found[0]?.message ?? '', /N\$1/)
  assertDocumented(review.findings)
})

test('a label or a power flag clears the unlabeled-net rule', () => {
  const labelled = addLabel(unlabeledNet(), 'SIG', { x: 100, y: 80 })
  assert.equal(findingsOf(reviewDesign(labelled).findings, 'net-without-label').length, 0)

  let powered = unlabeledNet()
  powered = addPart(powered, { symbol: 'PWR_VCC', at: { x: 50, y: 80 } }).design
  powered = addWire(powered, { x: 50, y: 80 }, { x: 100, y: 80 }).design
  assert.equal(findingsOf(reviewDesign(powered).findings, 'net-without-label').length, 0)
})

test('a short unlabeled net is not worth a label', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 200, y: 100 }, value: '1k' }).design
  design = addWire(design, { x: 100, y: 80 }, { x: 200, y: 80 }).design
  assert.equal(findingsOf(reviewDesign(design).findings, 'net-without-label').length, 0)
})

test('a purchasable part with no value is reported', () => {
  const review = reviewDesign(valuelessResistor())
  const found = findingsOf(review.findings, 'part-without-value')
  assert.equal(found.length, 1)
  assert.equal(found[0]?.severity, 'info')
  assert.deepEqual(found[0]?.refs, ['R1'])
  assert.match(found[0]?.message ?? '', /no value/)
  assertDocumented(review.findings)
})

test('a value clears the rule and power flags are exempt', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 }, ref: 'R1', value: '10k' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 300, y: 100 } }).design
  assert.equal(findingsOf(reviewDesign(design).findings, 'part-without-value').length, 0)
})

test('findings are ordered by severity then rule, and summarised', () => {
  const review = reviewDesign(ne555OnRails())
  assert.equal(review.summary.total, 8)
  assert.equal(review.summary.warnings, 2)
  assert.equal(review.summary.infos, 6)
  assert.deepEqual(review.summary.byRule, [
    { rule: 'ic-without-decoupling', count: 2 },
    { rule: 'unused-ic-pin', count: 6 },
  ])
  assert.deepEqual(
    review.findings.map((finding) => finding.severity),
    ['warning', 'warning', 'info', 'info', 'info', 'info', 'info', 'info'],
  )
  assert.ok(
    review.findings
      .slice(0, 2)
      .every((finding) => finding.rule === 'ic-without-decoupling'),
  )
})

test('info findings can be suppressed', () => {
  const quiet = reviewDesign(ne555OnRails(), { includeInfo: false })
  assert.equal(quiet.findings.length, 2)
  assert.ok(quiet.findings.every((finding) => finding.severity === 'warning'))
  assert.equal(quiet.summary.warnings, 2)
  assert.equal(quiet.summary.infos, 0)
  assert.deepEqual(quiet.summary.byRule, [{ rule: 'ic-without-decoupling', count: 2 }])
})

test('a pre-derived netlist can be reused', () => {
  const design = ne555OnRails()
  assert.deepEqual(reviewDesign(design, { netlist: deriveNetlist(design) }), reviewDesign(design))
})

test('review output is deterministic and serializable', () => {
  const first = reviewDesign(ne555OnRails())
  const second = reviewDesign(ne555OnRails())
  assert.deepEqual(first, second)
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first)
})

test('a negative decoupling radius is rejected', () => {
  assert.throws(() => reviewDesign(createDesign(), { decouplingRadius: -1 }), RangeError)
})

test('every rule is documented and reported with its catalogued severity', () => {
  const designs = [
    ne555OnRails(),
    ledOnRails('bare'),
    ne555WithInput({ stub: true }),
    unlabeledNet(),
    valuelessResistor(),
  ]
  const seen = new Set<string>()
  for (const design of designs) {
    for (const finding of reviewDesign(design).findings) {
      seen.add(finding.rule)
      assert.equal(documentedSeverity.get(finding.rule), finding.severity)
    }
  }
  assert.equal(REVIEW_RULES.length, 6)
  assert.equal(new Set(REVIEW_RULES.map((entry) => entry.rule)).size, 6)
  for (const entry of REVIEW_RULES) {
    assert.ok(entry.title.length > 0)
    assert.ok(seen.has(entry.rule), `no fixture triggers ${entry.rule}`)
  }
})
