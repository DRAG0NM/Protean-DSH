import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDesign, type Design } from '../design.ts'
import { addPart } from '../edits.ts'
import { autoPlace, findOverlaps, routeAll, routeOrthogonalAvoiding } from './index.ts'

function pair(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', ref: 'R1', at: { x: 0, y: 0 } }).design
  design = addPart(design, { symbol: 'R', ref: 'R2', at: { x: 0, y: 0 } }).design
  return design
}

test('the layout barrel exposes placement and routing', () => {
  assert.equal(typeof autoPlace, 'function')
  assert.equal(typeof findOverlaps, 'function')
  assert.equal(typeof routeAll, 'function')
  assert.equal(typeof routeOrthogonalAvoiding, 'function')
})

test('placement and routing compose on a fresh design', () => {
  const placed = autoPlace(pair())
  assert.deepEqual(findOverlaps(placed), [])

  const result = routeAll(placed, [{ from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }])
  assert.deepEqual(result.failed, [])
  assert.ok(result.wires.length > 0, 'the connection should produce wires')
  for (const wire of result.wires) {
    assert.ok(wire.a.x === wire.b.x || wire.a.y === wire.b.y, `wire ${wire.id} is not orthogonal`)
  }
})
