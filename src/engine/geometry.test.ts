import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  isOnSegmentInterior,
  mirrorPoint,
  normalizeMirror,
  normalizeRotation,
  placePin,
  rotatePoint,
  routeOrthogonal,
} from './geometry.ts'

test('a quarter turn goes clockwise on screen', () => {
  assert.deepEqual(rotatePoint({ x: 1, y: 0 }, 90), { x: 0, y: 1 })
  assert.deepEqual(rotatePoint({ x: 0, y: 1 }, 90), { x: -1, y: 0 })
  assert.deepEqual(rotatePoint({ x: 1, y: 0 }, 270), { x: 0, y: -1 })
  assert.deepEqual(rotatePoint({ x: 3, y: -4 }, 180), { x: -3, y: 4 })
})

test('mirroring flips across the named axis', () => {
  assert.deepEqual(mirrorPoint({ x: 5, y: 7 }, 'y'), { x: -5, y: 7 })
  assert.deepEqual(mirrorPoint({ x: 5, y: 7 }, 'x'), { x: 5, y: -7 })
  assert.deepEqual(mirrorPoint({ x: 5, y: 7 }, 'none'), { x: 5, y: 7 })
})

test('a pin is mirrored then rotated then placed', () => {
  const placed = placePin({ x: 0, y: -20 }, { at: { x: 100, y: 100 }, rotation: 90 })
  assert.deepEqual(placed, { x: 120, y: 100 })
})

test('normalizers reject values outside the vocabulary', () => {
  assert.equal(normalizeRotation(90), 90)
  assert.throws(() => normalizeRotation(45), /rotation must be one of/)
  assert.equal(normalizeMirror('horizontal'), 'x')
  assert.throws(() => normalizeMirror('diagonal'), /mirror must be one of/)
})

test('only the interior of a segment is a tap point', () => {
  const a = { x: 0, y: 0 }
  const b = { x: 100, y: 0 }
  assert.equal(isOnSegmentInterior({ x: 50, y: 0 }, a, b), true)
  assert.equal(isOnSegmentInterior({ x: 0, y: 0 }, a, b), false)
  assert.equal(isOnSegmentInterior({ x: 100, y: 0 }, a, b), false)
  assert.equal(isOnSegmentInterior({ x: 50, y: 1 }, a, b), false)
})

test('routing stays orthogonal and keeps both ends', () => {
  const segments = routeOrthogonal({ x: 0, y: 0 }, { x: 30, y: 40 })
  assert.equal(segments.length, 2)
  assert.deepEqual(segments[0], [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
  ])
  assert.deepEqual(segments[1], [
    { x: 30, y: 0 },
    { x: 30, y: 40 },
  ])
  assert.deepEqual(routeOrthogonal({ x: 5, y: 5 }, { x: 5, y: 5 }), [])
})
