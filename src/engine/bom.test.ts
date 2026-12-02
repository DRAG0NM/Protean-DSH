import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addPart, bomToCsv, buildBom, createDesign } from './index.ts'
import { dividerDesign } from '../testing.ts'

test('the divider bills one line per value', () => {
  const bom = buildBom(dividerDesign())
  assert.equal(bom.totalParts, 2)
  assert.equal(bom.totalLines, 2)
  assert.deepEqual(
    bom.items.map((item) => [item.symbol, item.value, item.quantity, item.refs.join(' ')]),
    [
      ['R', '10k', 1, 'R1'],
      ['R', '22k', 1, 'R2'],
    ],
  )
})

test('power flags and identical parts group away', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 0, y: 0 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 0 }, ref: 'R2', value: '1k' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 200, y: 0 } }).design
  const bom = buildBom(design)
  assert.equal(bom.totalLines, 1)
  assert.deepEqual(bom.items[0]?.refs, ['R1', 'R2'])
  assert.equal(bom.items[0]?.quantity, 2)
})

test('references sort naturally', () => {
  let design = createDesign()
  for (const ref of ['R10', 'R2', 'R1']) {
    design = addPart(design, { symbol: 'R', at: { x: 0, y: 0 }, ref, value: '1k' }).design
  }
  const bom = buildBom(design)
  assert.deepEqual(bom.items[0]?.refs, ['R1', 'R2', 'R10'])
})

test('csv quotes fields that need it', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 0, y: 0 }, value: '1k, 1%' }).design
  const csv = bomToCsv(buildBom(design))
  assert.ok(csv.startsWith('Symbol,Value,Quantity,References\n'))
  assert.ok(csv.includes('"1k, 1%"'))
})
