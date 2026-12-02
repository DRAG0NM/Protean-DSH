/**
 * Exact planar geometry for PCB copper.
 *
 * The schematic only ever draws horizontal and vertical wires, but PCB routing
 * runs at any angle, so the design rule check needs real segment geometry.
 * Clearance here is the exact distance between copper shapes: a bounding-box
 * approximation would both miss diagonal shorts and invent violations between
 * parallel tracks. Every routine answers one distance question; the caller
 * adds copper widths.
 *
 * @module protean/engine/pcb/geometry
 */

import type { Point } from '../geometry.ts'

/** Tolerance for floating point round-off in the orientation tests. */
const EPSILON = 1e-9

/** An axis-aligned rectangle in board coordinates. */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min
  if (value > max) return max
  return value
}

function within(value: number, min: number, max: number): boolean {
  return value >= min - EPSILON && value <= max + EPSILON
}

/**
 * Signed area of the triangle `abc`; zero when the points are collinear.
 * Integer tick coordinates keep the result exact.
 */
export function orient(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

/** True when the point lies on the segment, endpoints included. */
export function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  if (Math.abs(orient(a, b, point)) > EPSILON) return false
  return (
    within(point.x, Math.min(a.x, b.x), Math.max(a.x, b.x)) &&
    within(point.y, Math.min(a.y, b.y), Math.max(a.y, b.y))
  )
}

/**
 * True when the two segments share at least one point: a proper crossing, a
 * touch at an endpoint, or a collinear overlap.
 */
export function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const o1 = orient(a1, a2, b1)
  const o2 = orient(a1, a2, b2)
  const o3 = orient(b1, b2, a1)
  const o4 = orient(b1, b2, a2)
  const straddles = (first: number, second: number): boolean =>
    (first > EPSILON && second < -EPSILON) || (first < -EPSILON && second > EPSILON)
  if (straddles(o1, o2) && straddles(o3, o4)) return true
  // One endpoint on the other segment covers touching, collinear overlap and
  // degenerate segments, which the sign test alone does not.
  return (
    pointOnSegment(b1, a1, a2) ||
    pointOnSegment(b2, a1, a2) ||
    pointOnSegment(a1, b1, b2) ||
    pointOnSegment(a2, b1, b2)
  )
}

/**
 * Shortest distance from a point to a segment. The projection is clamped to
 * the segment, so the result is the perpendicular distance when the foot
 * falls inside the segment and the distance to an end otherwise.
 */
export function pointSegmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared <= EPSILON) {
    return Math.hypot(point.x - a.x, point.y - a.y)
  }
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared, 0, 1)
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

/**
 * Shortest distance between two segments.
 *
 * When the segments intersect the answer is zero. Otherwise the closest pair
 * of points of two disjoint compact segments always includes at least one
 * endpoint, so the four point-to-segment distances are exhaustive.
 */
export function segmentDistance(a1: Point, a2: Point, b1: Point, b2: Point): number {
  if (segmentsIntersect(a1, a2, b1, b2)) return 0
  return Math.min(
    pointSegmentDistance(a1, b1, b2),
    pointSegmentDistance(a2, b1, b2),
    pointSegmentDistance(b1, a1, a2),
    pointSegmentDistance(b2, a1, a2),
  )
}

/** Rectangle centred on `center` with the given copper size. */
export function rectAround(center: Point, width: number, height: number): Rect {
  const halfWidth = Math.abs(width) / 2
  const halfHeight = Math.abs(height) / 2
  return {
    left: center.x - halfWidth,
    top: center.y - halfHeight,
    right: center.x + halfWidth,
    bottom: center.y + halfHeight,
  }
}

/** True when the point lies inside or on the rectangle. */
export function pointInRectangle(point: Point, rect: Rect): boolean {
  return (
    within(point.x, rect.left, rect.right) && within(point.y, rect.top, rect.bottom)
  )
}

/** Distance from a point to the filled rectangle; zero when inside. */
export function pointRectangleDistance(point: Point, rect: Rect): number {
  const dx = Math.max(rect.left - point.x, 0, point.x - rect.right)
  const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom)
  return Math.hypot(dx, dy)
}

/**
 * Distance from a segment to the filled rectangle; zero when they overlap.
 * Outside the rectangle the closest point lies on one of the four edges, so
 * the edge distances determine the answer.
 */
export function segmentRectangleDistance(a: Point, b: Point, rect: Rect): number {
  if (pointInRectangle(a, rect) || pointInRectangle(b, rect)) return 0
  const topLeft: Point = { x: rect.left, y: rect.top }
  const topRight: Point = { x: rect.right, y: rect.top }
  const bottomRight: Point = { x: rect.right, y: rect.bottom }
  const bottomLeft: Point = { x: rect.left, y: rect.bottom }
  const edges: Array<[Point, Point]> = [
    [topLeft, topRight],
    [topRight, bottomRight],
    [bottomRight, bottomLeft],
    [bottomLeft, topLeft],
  ]
  let best = Number.POSITIVE_INFINITY
  for (const [first, second] of edges) {
    if (segmentsIntersect(a, b, first, second)) return 0
    best = Math.min(best, segmentDistance(a, b, first, second))
  }
  return best
}

/** True when the point lies inside or on the circle. */
export function pointInCircle(point: Point, center: Point, radius: number): boolean {
  if (radius < 0) return false
  return Math.hypot(point.x - center.x, point.y - center.y) <= radius + EPSILON
}

/** Distance from a segment to the filled circle; zero when they overlap. */
export function segmentCircleDistance(
  a: Point,
  b: Point,
  center: Point,
  radius: number,
): number {
  return Math.max(0, pointSegmentDistance(center, a, b) - Math.max(0, radius))
}
