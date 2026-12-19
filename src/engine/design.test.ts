import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addLabel,
  addPart,
  addWire,
  canonicalize,
  createDesign,
  parseDesign,
  serializeDesign,
  summarizeDesign,
  validateDesign,
} from './index.ts'
import { dividerDesign } from '../testing.ts'

test('a fresh design validates', () => {
  const design = createDesign()
  const result = validateDesign(design)
  assert.deepEqual(result.problems, [])
  assert.equal(result.ok, true)
})

test('sheet sizes must remain positive when normalized to whole ticks', () => {
  for (const key of ['width', 'height'] as const) {
    const design = createDesign()
    design.sheet[key] = 0.1
    assert.deepEqual(validateDesign(design).problems.map((problem) => problem.path), [`sheet.${key}`])
    assert.throws(() => createDesign({ sheet: design.sheet }), new RegExp(`sheet\\.${key}`))
    assert.throws(() => parseDesign(JSON.stringify(design)), new RegExp(`sheet\\.${key}`))
    design.sheet[key] = 0.5
    assert.equal(canonicalize(design).sheet[key], 1)
  }
})

test('validation reports the path of every problem', () => {
  const result = validateDesign({ version: 9, sheet: {}, parts: [{ ref: 'R1' }], wires: [], junctions: [], labels: [] })
  assert.equal(result.ok, false)
  const paths = result.problems.map((problem) => problem.path)
  assert.ok(paths.includes('version'))
  assert.ok(paths.includes('sheet.width'))
  assert.ok(paths.includes('parts[0].symbol'))
})

test('duplicate references are rejected', () => {
  const design = createDesign()
  const first = addPart(design, { symbol: 'R', at: { x: 0, y: 0 }, ref: 'R1' })
  assert.throws(
    () => addPart(first.design, { symbol: 'R', at: { x: 100, y: 0 }, ref: 'R1' }),
    /already used/,
  )
  const result = validateDesign({
    ...first.design,
    parts: [first.design.parts[0], { ...first.design.parts[0], at: { x: 100, y: 0 } }],
  })
  assert.equal(result.ok, false)
  assert.ok(result.problems.some((problem) => /duplicate reference/.test(problem.message)))
})

test('serialization is canonical and round-trips', () => {
  const design = dividerDesign()
  const text = serializeDesign(design)
  assert.equal(text, serializeDesign(canonicalize(design)))
  assert.equal(text, serializeDesign(parseDesign(text)))
  assert.ok(text.endsWith('\n'))
})

test('wire order does not change the bytes', () => {
  let a = createDesign()
  a = addWire(a, { x: 100, y: 0 }, { x: 0, y: 0 }).design
  let b = createDesign()
  b = addWire(b, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  assert.equal(serializeDesign(a), serializeDesign(b))
})

test('parsing rejects malformed input with a design error', () => {
  assert.throws(() => parseDesign('not json'), /not valid JSON/)
  assert.throws(() => parseDesign({ version: 1 }), /invalid design/)
})

test('labels require a net name', () => {
  const design = createDesign()
  assert.throws(() => addLabel(design, '   ', { x: 0, y: 0 }), /non-empty net name/)
})

test('summary counts what is on the sheet', () => {
  const summary = summarizeDesign(dividerDesign())
  assert.equal(summary.parts, 4)
  assert.equal(summary.wires, 3)
  assert.equal(summary.labels, 1)
  assert.equal(summary.sheet, '11 x 8.5 in')
})
