import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createDesign, type Design } from '../design.ts'
import { addPart, addWire } from '../edits.ts'
import type { Point } from '../geometry.ts'
import { partBounds } from './placement.ts'
import {
  routeAll,
  routeOrthogonalAvoiding,
  type Obstacle,
  type RouteRect,
  type RouteSegment,
} from './routing.ts'

function designWith(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', ref: 'R1', at: { x: 100, y: 100 } }).design
  design = addPart(design, { symbol: 'R', ref: 'R2', at: { x: 600, y: 100 } }).design
  return design
}

function assertOrthogonal(path: Point[]): void {
  for (let index = 0; index + 1 < path.length; index += 1) {
    const a = path[index] as Point
    const b = path[index + 1] as Point
    assert.ok(a.x === b.x || a.y === b.y, `segment ${index} is not orthogonal`)
  }
}

/** Intersection of an axis-aligned segment's bounding box with an axis-aligned box. */
function boxesMeet(a: Point, b: Point, x1: number, y1: number, x2: number, y2: number): boolean {
  return (
    Math.min(a.x, b.x) <= x2 &&
    Math.max(a.x, b.x) >= x1 &&
    Math.min(a.y, b.y) <= y2 &&
    Math.max(a.y, b.y) >= y1
  )
}

function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  if (a.x === b.x) {
    return point.x === a.x && point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y)
  }
  return point.y === a.y && point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x)
}

/** Every path vertex, and every segment between them, is clear of the obstacles. */
function assertPathAvoids(path: Point[], obstacles: Obstacle[]): void {
  for (let index = 0; index + 1 < path.length; index += 1) {
    const a = path[index] as Point
    const b = path[index + 1] as Point
    for (const obstacle of obstacles) {
      if ('x1' in obstacle) {
        const hit = boxesMeet(
          a,
          b,
          Math.min(obstacle.x1, obstacle.x2),
          Math.min(obstacle.y1, obstacle.y2),
          Math.max(obstacle.x1, obstacle.x2),
          Math.max(obstacle.y1, obstacle.y2),
        )
        assert.equal(hit, false, `segment ${index} crosses a rectangle obstacle`)
      } else if ('a' in obstacle) {
        const hit = boxesMeet(
          a,
          b,
          Math.min(obstacle.a.x, obstacle.b.x),
          Math.min(obstacle.a.y, obstacle.b.y),
          Math.max(obstacle.a.x, obstacle.b.x),
          Math.max(obstacle.a.y, obstacle.b.y),
        )
        assert.equal(hit, false, `segment ${index} crosses a segment obstacle`)
      } else {
        assert.equal(pointOnSegment(obstacle, a, b), false, `segment ${index} crosses a point obstacle`)
      }
    }
  }
}

function segmentEntersOpenRect(a: Point, b: Point, rect: RouteRect): boolean {
  const x1 = Math.min(rect.x1, rect.x2)
  const y1 = Math.min(rect.y1, rect.y2)
  const x2 = Math.max(rect.x1, rect.x2)
  const y2 = Math.max(rect.y1, rect.y2)
  if (a.y === b.y) {
    if (!(a.y > y1 && a.y < y2)) return false
    return Math.max(Math.min(a.x, b.x), x1) < Math.min(Math.max(a.x, b.x), x2)
  }
  if (!(a.x > x1 && a.x < x2)) return false
  return Math.max(Math.min(a.y, b.y), y1) < Math.min(Math.max(a.y, b.y), y2)
}

test('a clear run is one straight segment', () => {
  const path = routeOrthogonalAvoiding({ x: 0, y: 0 }, { x: 300, y: 0 })
  assert.deepEqual(path, [
    { x: 0, y: 0 },
    { x: 300, y: 0 },
  ])
})

test('an unblocked diagonal pair is one corner', () => {
  const path = routeOrthogonalAvoiding({ x: 0, y: 0 }, { x: 100, y: 100 })
  assert.ok(path)
  assertOrthogonal(path)
  assert.equal(path.length, 3)
  assert.deepEqual(path[0], { x: 0, y: 0 })
  assert.deepEqual(path[path.length - 1], { x: 100, y: 100 })
})

test('a rectangle obstacle forces a two-bend detour', () => {
  const obstacle: RouteRect = { x1: 100, y1: -50, x2: 200, y2: 50 }
  const path = routeOrthogonalAvoiding({ x: 0, y: 0 }, { x: 300, y: 0 }, [obstacle])
  assert.ok(path)
  assertOrthogonal(path)
  assert.deepEqual(path[0], { x: 0, y: 0 })
  assert.deepEqual(path[path.length - 1], { x: 300, y: 0 })
  assertPathAvoids(path, [obstacle])
  assert.equal(path.length - 2, 2, 'one detour is cheaper than a staircase')
})

test('a point obstacle is dodged', () => {
  const obstacle = { x: 100, y: 0 }
  const path = routeOrthogonalAvoiding({ x: 0, y: 0 }, { x: 200, y: 0 }, [obstacle])
  assert.ok(path)
  assertOrthogonal(path)
  assertPathAvoids(path, [obstacle])
  assert.equal(path.length - 2, 2)
})

test('a segment obstacle is dodged', () => {
  const obstacle: RouteSegment = { a: { x: 100, y: -100 }, b: { x: 100, y: 100 } }
  const path = routeOrthogonalAvoiding({ x: 0, y: 0 }, { x: 200, y: 0 }, [obstacle])
  assert.ok(path)
  assertOrthogonal(path)
  assertPathAvoids(path, [obstacle])
  assert.equal(path.length - 2, 2)
})

test('a walled-in target is unreachable', () => {
  const walls: RouteRect[] = [
    { x1: 450, y1: 400, x2: 550, y2: 420 },
    { x1: 450, y1: 580, x2: 550, y2: 600 },
    { x1: 450, y1: 400, x2: 470, y2: 600 },
    { x1: 530, y1: 400, x2: 550, y2: 600 },
  ]
  assert.equal(routeOrthogonalAvoiding({ x: 100, y: 500 }, { x: 500, y: 500 }, walls), null)
})

test('routeAll turns a connection into a chain of orthogonal wires', () => {
  const design = designWith()
  const connection = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }
  const snapshot = structuredClone(design)

  const result = routeAll(design, [connection], { avoidBodies: false })
  assert.deepEqual(result.failed, [])
  assert.equal(result.wires.length, 2)
  assert.deepEqual(
    result.wires.map((wire) => wire.id),
    ['w1', 'w2'],
  )
  assert.deepEqual(result.wires[0]?.a, { x: 100, y: 120 })
  assert.deepEqual(result.wires[1]?.b, { x: 600, y: 80 })
  assert.deepEqual(result.wires[0]?.b, result.wires[1]?.a)
  for (const wire of result.wires) {
    assert.ok(wire.a.x === wire.b.x || wire.a.y === wire.b.y, `wire ${wire.id} is not orthogonal`)
  }
  assert.deepEqual(design, snapshot, 'routeAll must not edit the design')
  assert.deepEqual(result, routeAll(design, [connection], { avoidBodies: false }), 'routing is deterministic')
})

test('routeAll detours around symbol bodies by default', () => {
  const design = designWith()
  const connection = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }
  const direct = routeAll(design, [connection], { avoidBodies: false })
  const avoided = routeAll(design, [connection])

  assert.deepEqual(avoided.failed, [])
  assert.ok(avoided.wires.length > direct.wires.length, 'the detour should need more segments')
  assert.deepEqual(avoided.wires[0]?.a, { x: 100, y: 120 })
  assert.deepEqual(avoided.wires[avoided.wires.length - 1]?.b, { x: 600, y: 80 })

  const bodies = design.parts.map((part) => {
    const bounds = partBounds(part)
    return { x1: bounds.minX, y1: bounds.minY, x2: bounds.maxX, y2: bounds.maxY }
  })
  for (const wire of avoided.wires) {
    for (const body of bodies) {
      assert.equal(segmentEntersOpenRect(wire.a, wire.b, body), false, `wire ${wire.id} cuts a body`)
    }
  }
})

test('routeAll reports a connection with no path instead of throwing', () => {
  const design = designWith()
  const walls: RouteRect[] = [
    { x1: 570, y1: 30, x2: 630, y2: 40 },
    { x1: 570, y1: 120, x2: 630, y2: 130 },
    { x1: 560, y1: 30, x2: 570, y2: 130 },
    { x1: 630, y1: 30, x2: 640, y2: 130 },
  ]
  const connection = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }

  const result = routeAll(design, [connection], { extraObstacles: walls })
  assert.deepEqual(result.wires, [])
  assert.equal(result.failed.length, 1)
  assert.equal(result.failed[0]?.reason, 'unreachable')
  assert.deepEqual(result.failed[0]?.connection, connection)
  assert.deepEqual(result.failed[0]?.from, { x: 100, y: 120 })
  assert.deepEqual(result.failed[0]?.to, { x: 600, y: 80 })
})

test('routeAll rejects a pin that is not on the sheet', () => {
  const design = designWith()
  assert.throws(
    () =>
      routeAll(design, [
        { from: { ref: 'R1', pin: '1' }, to: { ref: 'R9', pin: '2' } },
      ]),
    /no pin R9\.2/,
  )
})

test('routeAll routes the reachable connections and reports only the blocked one', () => {
  let design = designWith()
  design = addPart(design, { symbol: 'R', ref: 'R3', at: { x: 100, y: 600 } }).design
  const reachable = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R3', pin: '1' } }
  const blocked = { from: { ref: 'R1', pin: '1' }, to: { ref: 'R2', pin: '1' } }
  const walls: RouteRect[] = [
    { x1: 570, y1: 30, x2: 630, y2: 40 },
    { x1: 570, y1: 120, x2: 630, y2: 130 },
    { x1: 560, y1: 30, x2: 570, y2: 130 },
    { x1: 630, y1: 30, x2: 640, y2: 130 },
  ]

  const result = routeAll(design, [reachable, blocked], { extraObstacles: walls })
  assert.ok(result.wires.length > 0, 'the reachable connection should produce wires')
  assert.equal(result.failed.length, 1, 'only the walled-in connection should fail')
  assert.deepEqual(result.failed[0]?.connection, blocked)
  assert.deepEqual(result.failed[0]?.from, { x: 100, y: 80 })
  assert.deepEqual(result.failed[0]?.to, { x: 600, y: 80 })
  const ids = new Set(result.wires.map((wire) => wire.id))
  assert.equal(ids.size, result.wires.length, 'wire ids must be unique')
  for (const wire of result.wires) {
    assert.ok(wire.a.x === wire.b.x || wire.a.y === wire.b.y, `wire ${wire.id} is not orthogonal`)
  }
})

test('routeAll continues the design wire ids instead of reusing them', () => {
  let design = designWith()
  design = addWire(design, { x: 0, y: 0 }, { x: 50, y: 0 }).design
  const snapshot = structuredClone(design)
  const connection = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }

  const result = routeAll(design, [connection], { avoidBodies: false })
  assert.deepEqual(result.failed, [])
  assert.deepEqual(
    result.wires.map((wire) => wire.id),
    ['w2', 'w3'],
    'the existing w1 must not be reused',
  )
  assert.deepEqual(design, snapshot, 'routeAll must not edit the design')
})

test('routeAll treats a pin joined to itself as already connected', () => {
  const design = designWith()
  const result = routeAll(design, [{ from: { ref: 'R1', pin: '1' }, to: { ref: 'R1', pin: '1' } }])
  assert.deepEqual(result.wires, [])
  assert.deepEqual(result.failed, [])
})

test('routeAll reports a connection it cannot search inside the node budget', () => {
  const design = designWith()
  const connection = { from: { ref: 'R1', pin: '2' }, to: { ref: 'R2', pin: '1' } }
  const result = routeAll(design, [connection], { maxNodes: 1 })
  assert.deepEqual(result.wires, [])
  assert.equal(result.failed.length, 1)
  assert.equal(result.failed[0]?.reason, 'unreachable')
})
