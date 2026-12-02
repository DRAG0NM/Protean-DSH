import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  addPart,
  addWire,
  checkDesign,
  connectPins,
  createDesign,
  RULE_CATALOG,
  type Design,
} from './index.ts'
import { dividerDesign } from '../testing.ts'

test('the divider passes with no findings', () => {
  const result = checkDesign(dividerDesign())
  assert.equal(result.summary.errors, 0)
  assert.equal(result.summary.warnings, 0)
  assert.equal(result.ok, true)
})

test('a lone part reports both pins as unconnected', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 } }).design
  const result = checkDesign(design)
  assert.equal(result.summary.errors, 2)
  assert.ok(result.issues.every((issue) => issue.rule === 'unconnected-pin'))
})

test('two outputs on one net conflict', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'NE555', at: { x: 300, y: 300 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'NE555', at: { x: 700, y: 300 }, ref: 'U2' }).design
  const connected = connectPins(design, { ref: 'U1', pin: '3' }, { ref: 'U2', pin: '3' })
  const result = checkDesign(connected.design)
  const conflict = result.issues.find((issue) => issue.rule === 'output-conflict')
  assert.ok(conflict, 'expected an output conflict')
  assert.match(conflict.message, /U1\.3/)
})

test('a wire with no pins on it floats', () => {
  let design: Design = createDesign()
  design = addWire(design, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  const result = checkDesign(design)
  assert.ok(result.issues.some((issue) => issue.rule === 'floating-net'))
})

test('info findings stay out unless asked for', () => {
  let design: Design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 0, y: 0 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 100, y: 0 } }).design
  design = addWire(design, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  design = addWire(design, { x: 50, y: -100 }, { x: 50, y: 100 }).design
  const quiet = checkDesign(design)
  assert.equal(quiet.summary.infos, 0)
  const loud = checkDesign(design, { includeInfo: true })
  assert.ok(loud.summary.infos > 0)
})

test('every reported rule is documented in the catalogue', () => {
  const known = new Set(RULE_CATALOG.map((entry) => entry.rule))
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 100 } }).design
  design = addWire(design, { x: 0, y: 400 }, { x: 100, y: 400 }).design
  const result = checkDesign(design, { includeInfo: true })
  for (const issue of result.issues) assert.ok(known.has(issue.rule), `undocumented rule ${issue.rule}`)
})
