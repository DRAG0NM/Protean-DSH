import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addPart, addWire, createDesign, type Design } from '../index.ts'
import { formatSimulation, simulate } from './index.ts'

/** One LOGICSTATE and one LOGICPROBE sharing a net. */
function stimulusDesign(): Design {
  let design = addPart(createDesign(), {
    symbol: 'LOGICSTATE',
    at: { x: 200, y: 200 },
    ref: 'ST1',
  }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 400, y: 200 }, ref: 'PR1' }).design
  return addWire(design, { x: 200, y: 200 }, { x: 400, y: 200 }).design
}

test('an empty simulation gets an explicit no-nets sentence', () => {
  const text = formatSimulation(simulate(createDesign()))
  assert.equal(text.split('\n')[0], 'simulation converged after 1 iteration')
  assert.match(text, /no nets to simulate/)
  assert.match(text, /diagnostics \(0\):/)
  assert.match(text, /  none/)
})

test('the report lists each net, its level and its drivers', () => {
  const result = simulate(stimulusDesign())
  const text = formatSimulation(result)
  assert.match(text, /nets \(1\):/)
  assert.match(text, /N\$1 = 0/)
  assert.match(text, /ST1\.1 drives 0/)
  assert.match(text, /diagnostics \(0\):/)
  assert.equal(formatSimulation(result), text, 'formatting must be deterministic')
})

test('the report lists diagnostics after the nets', () => {
  let design = addPart(createDesign(), {
    symbol: 'LOGICSTATE',
    at: { x: 200, y: 200 },
    ref: 'ST1',
  }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 400, y: 200 }, ref: 'ST2' }).design
  design = addWire(design, { x: 200, y: 200 }, { x: 400, y: 200 }).design
  const text = formatSimulation(simulate(design, { states: { ST1: '0', ST2: '1' } }))
  assert.match(text, /diagnostics \(1\):/)
  assert.match(text, /\[contention\]/)
  assert.ok(
    text.indexOf('nets (1):') < text.indexOf('diagnostics (1):'),
    'nets section should come before diagnostics',
  )
})
