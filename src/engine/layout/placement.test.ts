import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDesign, serializeDesign, type Design } from '../design.ts'
import { addPart } from '../edits.ts'
import { autoPlace, findOverlaps, partBounds } from './placement.ts'

interface PartSpec {
  symbol: string
  ref: string
  at?: { x: number; y: number }
  rotation?: number
}

function designWith(parts: PartSpec[], sheet?: { width: number; height: number }): Design {
  let design = createDesign(sheet ? { sheet } : {})
  for (const part of parts) {
    design = addPart(design, {
      symbol: part.symbol,
      ref: part.ref,
      at: part.at ?? { x: 0, y: 0 },
      rotation: part.rotation ?? 0,
    }).design
  }
  return design
}

test('autoPlace puts every body on the sheet without overlaps', () => {
  const design = designWith([
    { symbol: 'R', ref: 'R1' },
    { symbol: 'R', ref: 'R2' },
    { symbol: 'C', ref: 'C1' },
    { symbol: 'LED', ref: 'D1' },
    { symbol: 'NE555', ref: 'U1' },
  ])
  const placed = autoPlace(design)

  assert.deepEqual(findOverlaps(placed), [])
  assert.equal(new Set(placed.parts.map((part) => `${part.at.x},${part.at.y}`)).size, 5)
  for (const part of placed.parts) {
    const bounds = partBounds(part)
    assert.ok(bounds.minX >= 0, `${part.ref} starts left of the sheet`)
    assert.ok(bounds.minY >= 0, `${part.ref} starts above the sheet`)
    assert.ok(bounds.maxX <= placed.sheet.width, `${part.ref} ends right of the sheet`)
    assert.ok(bounds.maxY <= placed.sheet.height, `${part.ref} ends below the sheet`)
  }
})

test('autoPlace is deterministic and leaves the input alone', () => {
  const design = designWith([
    { symbol: 'R', ref: 'R1' },
    { symbol: 'C', ref: 'C1' },
    { symbol: 'NE555', ref: 'U1' },
  ])
  const snapshot = structuredClone(design)
  const first = autoPlace(design)
  const second = autoPlace(design)

  assert.deepEqual(first, second)
  assert.equal(serializeDesign(first), serializeDesign(second))
  assert.deepEqual(design, snapshot)
})

test('autoPlace snaps part origins to the grid', () => {
  const design = designWith([
    { symbol: 'R', ref: 'R1' },
    { symbol: 'C', ref: 'C1' },
    { symbol: 'NE555', ref: 'U1' },
  ])
  const placed = autoPlace(design, { grid: 25 })
  for (const part of placed.parts) {
    assert.equal(Math.abs(part.at.x % 25), 0, `${part.ref} x is off the grid`)
    assert.equal(Math.abs(part.at.y % 25), 0, `${part.ref} y is off the grid`)
  }
})

test('autoPlace keeps rotation and mirror, and drops stale wiring by default', () => {
  let design = designWith([
    { symbol: 'R', ref: 'R1', rotation: 90 },
    { symbol: 'R', ref: 'R2' },
  ])
  design = {
    ...design,
    wires: [{ id: 'w1', a: { x: 0, y: 0 }, b: { x: 100, y: 0 } }],
    junctions: [{ x: 50, y: 0 }],
    labels: [{ net: 'SIG', at: { x: 50, y: 0 } }],
  }

  const placed = autoPlace(design)
  assert.equal(placed.parts[0]?.rotation, 90)
  assert.deepEqual(placed.wires, [])
  assert.deepEqual(placed.junctions, [])
  assert.deepEqual(placed.labels, [])

  const kept = autoPlace(design, { keepWiring: true })
  assert.equal(kept.wires.length, 1)
  assert.equal(kept.junctions.length, 1)
  assert.equal(kept.labels.length, 1)
})

test('autoPlace refuses a sheet that cannot hold the parts', () => {
  const design = designWith([{ symbol: 'NE555', ref: 'U1' }], { width: 100, height: 100 })
  assert.throws(() => autoPlace(design), /does not fit/)
})

test('findOverlaps uses the transformed body box, not the upright symbol', () => {
  const quarterTurned = designWith([
    { symbol: 'R', ref: 'R1', at: { x: 100, y: 100 } },
    { symbol: 'R', ref: 'R2', at: { x: 100, y: 128 }, rotation: 90 },
  ])
  assert.deepEqual(findOverlaps(quarterTurned), [])

  const upright = designWith([
    { symbol: 'R', ref: 'R1', at: { x: 100, y: 100 } },
    { symbol: 'R', ref: 'R2', at: { x: 100, y: 128 } },
  ])
  assert.deepEqual(findOverlaps(upright), [{ a: 'R1', b: 'R2' }])
})

test('partBounds reports the body of an unrotated part', () => {
  const design = designWith([{ symbol: 'R', ref: 'R1', at: { x: 100, y: 100 } }])
  const part = design.parts[0]
  assert.ok(part)
  assert.deepEqual(partBounds(part), { minX: 92, minY: 80, maxX: 108, maxY: 120 })
})
