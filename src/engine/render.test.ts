import { test } from 'node:test'
import assert from 'node:assert/strict'

import { renderSvg } from './index.ts'
import { dividerDesign } from '../testing.ts'

test('the drawing is a standalone svg document', () => {
  const svg = renderSvg(dividerDesign())
  assert.ok(svg.startsWith('<svg'))
  assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'))
  assert.ok(svg.trimEnd().endsWith('</svg>'))
  assert.ok(svg.includes('>R1<'))
  assert.ok(svg.includes('OUT'))
  assert.ok(!svg.includes('NaN'))
  assert.ok(!svg.includes('undefined'))
})

test('the theme changes the drawing', () => {
  const light = renderSvg(dividerDesign(), { theme: 'light' })
  const dark = renderSvg(dividerDesign(), { theme: 'dark' })
  assert.notEqual(light, dark)
})

test('an empty sheet still renders', () => {
  let design = dividerDesign()
  design = { ...design, parts: [], wires: [], junctions: [], labels: [] }
  const svg = renderSvg(design)
  assert.ok(svg.startsWith('<svg'))
  assert.ok(!svg.includes('NaN'))
})
