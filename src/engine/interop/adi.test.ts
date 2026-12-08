import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addPart, createDesign } from '../index.ts'
import { PROTEUS_PRIMITIVE_MODELS, exportProteusAdi } from './adi.ts'

test('the ADI script maps primitive symbols and skips physical parts', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'NAND_2', at: { x: 100, y: 100 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'NOT', at: { x: 300, y: 100 }, ref: 'U2' }).design
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 0, y: 0 }, ref: 'ST1' }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 500, y: 100 }, ref: 'PR1' }).design
  design = addPart(design, { symbol: 'R', at: { x: 700, y: 100 }, ref: 'R1' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 800, y: 0 } }).design

  const adi = exportProteusAdi(design)
  assert.ok(adi.startsWith('; Protean'))
  assert.ok(adi.includes('IF DEVICE="LOGICSTATE"'))
  assert.ok(adi.includes('PRIMITIVE="DIGITAL,RTDSTATE",HIDE'))
  assert.ok(adi.includes('IF DEVICE="LOGICPROBE"'))
  assert.ok(adi.includes('PRIMITIVE="DIGITAL,RTDPROBE",HIDE'))
  assert.ok(adi.includes('IF DEVICE="NOT"'))
  assert.ok(adi.includes('PRIMITIVE="DIGITAL,INVERTER",HIDE'))
  assert.ok(adi.includes('IF DEVICE="NAND_2"'))
  assert.ok(adi.includes('PRIMITIVE="DIGITAL",HIDE'))
  assert.ok(!adi.includes('IF DEVICE="R"'))
  assert.ok(!adi.includes('IF DEVICE="PWR_VCC"'))
  assert.ok(adi.trimEnd().endsWith('END'))
})

test('the ADI script is deterministic and names devices in natural order', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'OR_3', at: { x: 0, y: 0 }, ref: 'U2' }).design
  design = addPart(design, { symbol: 'AND_2', at: { x: 0, y: 200 }, ref: 'U1' }).design
  design = addPart(design, { symbol: 'NOT', at: { x: 0, y: 400 }, ref: 'U10' }).design
  const first = exportProteusAdi(design)
  const second = exportProteusAdi(design)
  assert.equal(first, second)
  const order = ['"AND_2"', '"NOT"', '"OR_3"'].map((needle) => first.indexOf(needle))
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
})

test('the primitive table covers every gate symbol the library defines', () => {
  for (const name of ['LOGICSTATE', 'LOGICPROBE', 'NOT', 'AND_2', 'OR_2', 'NAND_2', 'NOR_2', 'XOR_2', 'AND_3', 'OR_3', 'NAND_3', 'NOR_3']) {
    assert.equal(typeof PROTEUS_PRIMITIVE_MODELS[name], 'string', `${name} has a model mapping`)
  }
})
