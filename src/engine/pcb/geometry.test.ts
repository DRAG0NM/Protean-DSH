import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  orient,
  pointInCircle,
  pointInRectangle,
  pointOnSegment,
  pointRectangleDistance,
  pointSegmentDistance,
  rectAround,
  segmentCircleDistance,
  segmentDistance,
  segmentRectangleDistance,
  segmentsIntersect,
} from './geometry.ts'
import type { Point, Rect } from './geometry.ts'

const p = (x: number, y: number): Point => ({ x, y })

test('point to segment distance clamps to the segment ends', () => {
  assert.equal(pointSegmentDistance(p(3, 4), p(0, 0), p(10, 0)), 4)
  assert.equal(pointSegmentDistance(p(-30, 0), p(0, 0), p(10, 0)), 30)
  assert.equal(pointSegmentDistance(p(40, 0), p(0, 0), p(10, 0)), 30)
})

test('point to segment distance follows a diagonal', () => {
  // Line through (0,0) and (4,3): the perpendicular distance from (0,3) is 12/5.
  const distance = pointSegmentDistance(p(0, 3), p(0, 0), p(4, 3))
  assert.ok(Math.abs(distance - 12 / 5) < 1e-12)
})

test('parallel segments keep their exact separation', () => {
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(0, 20), p(100, 20)), 20)
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(-40, 30), p(40, 30)), 30)
})

test('crossing and touching segments are zero apart', () => {
  assert.equal(segmentDistance(p(0, 50), p(100, 50), p(50, 0), p(50, 100)), 0)
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(100, 0), p(100, 100)), 0)
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(50, 0), p(50, 100)), 0)
  assert.equal(segmentDistance(p(0, 0), p(4, 4), p(0, 4), p(4, 0)), 0)
})

test('collinear segments are measured along the line', () => {
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(50, 0), p(150, 0)), 0)
  assert.equal(segmentDistance(p(0, 0), p(100, 0), p(200, 0), p(300, 0)), 100)
})

test('segment distance is real geometry, not a bounding box', () => {
  // The bounding boxes overlap, but the parallel segments are 5 ticks apart.
  assert.equal(segmentDistance(p(0, 0), p(6, 8), p(4, -3), p(10, 5)), 5)
})

test('point distances to a rectangle and a circle', () => {
  const rect: Rect = { left: 10, right: 20, top: 10, bottom: 20 }
  assert.equal(pointInRectangle(p(15, 15), rect), true)
  assert.equal(pointInRectangle(p(10, 20), rect), true)
  assert.equal(pointRectangleDistance(p(15, 15), rect), 0)
  assert.equal(pointRectangleDistance(p(0, 15), rect), 10)
  assert.equal(pointRectangleDistance(p(0, 0), rect), Math.hypot(10, 10))

  assert.equal(pointInCircle(p(105, 200), p(100, 200), 5), true)
  assert.equal(pointInCircle(p(106, 200), p(100, 200), 5), false)
})

test('segment to rectangle distance handles passes, corners and overlaps', () => {
  const rect: Rect = { left: 10, right: 20, top: 10, bottom: 20 }
  // Passing above: closest approach is between the interiors of both shapes.
  assert.equal(segmentRectangleDistance(p(0, 0), p(30, 0), rect), 10)
  // Passing through: zero.
  assert.equal(segmentRectangleDistance(p(15, 0), p(15, 30), rect), 0)
  // Passing beside: the distance to the nearest corner region.
  assert.equal(segmentRectangleDistance(p(-30, 15), p(-10, 15), rect), 20)
})

test('segment to circle distance subtracts the radius', () => {
  assert.equal(segmentCircleDistance(p(0, 0), p(100, 0), p(50, 30), 10), 20)
  assert.equal(segmentCircleDistance(p(50, 0), p(50, 100), p(50, 30), 10), 0)
  assert.equal(segmentCircleDistance(p(0, 0), p(100, 0), p(50, 20), 25), 0)
})

test('rectangle helper and orientation predicates', () => {
  assert.deepEqual(rectAround(p(100, 200), 20, 10), {
    left: 90,
    top: 195,
    right: 110,
    bottom: 205,
  })
  assert.equal(orient(p(0, 0), p(1, 0), p(0, 1)), 1)
  assert.equal(orient(p(0, 0), p(1, 0), p(2, 0)), 0)
  assert.equal(pointOnSegment(p(5, 0), p(0, 0), p(10, 0)), true)
  assert.equal(pointOnSegment(p(5, 1), p(0, 0), p(10, 0)), false)
})

test('segment intersection includes touching and collinear overlap', () => {
  assert.equal(segmentsIntersect(p(0, 0), p(10, 0), p(0, 10), p(10, 10)), false)
  assert.equal(segmentsIntersect(p(0, 0), p(10, 0), p(5, 0), p(15, 0)), true)
  assert.equal(segmentsIntersect(p(0, 0), p(10, 0), p(10, 0), p(10, 10)), true)
  assert.equal(segmentsIntersect(p(0, 0), p(10, 10), p(0, 10), p(10, 0)), true)
})
