/**
 * Coordinate space for the whole engine.
 *
 * Every coordinate is an integer tick of 0.01 inch (10 mil), which is the
 * finest grid a schematic sheet normally needs. Integers keep connectivity
 * exact: a junction and a wire end at the same place share a key, with no
 * floating point tolerance to tune.
 *
 * A part's pin position is
 * `rotate(mirror(pin.at, mirror), rotation) + part.at`,
 * in that order: the symbol is mirrored in its own frame, then rotated about
 * the part origin, then moved to the part position.
 *
 * @module protean/engine/geometry
 */

/** An integer point on the tick grid. */
export interface Point {
  x: number
  y: number
}

/** Supported part rotations, in degrees clockwise on screen. */
export const ROTATIONS = Object.freeze([0, 90, 180, 270] as const)

/** Supported mirror modes; `none` leaves the symbol as drawn. */
export const MIRRORS = Object.freeze(['none', 'x', 'y'] as const)

export type Rotation = (typeof ROTATIONS)[number]
export type Mirror = (typeof MIRRORS)[number]

const MIRROR_ALIASES: ReadonlyMap<string, Mirror> = new Map([
  ['none', 'none'],
  ['', 'none'],
  ['x', 'x'],
  ['y', 'y'],
  ['horizontal', 'x'],
  ['vertical', 'y'],
])

/** Ticks in one inch. */
export const TICKS_PER_INCH = 100

/** Ticks in one mil (1/1000 inch). */
export const TICKS_PER_MIL = 0.1

/** Round a point onto the tick grid. */
export function normalizePoint(value: unknown): Point {
  if (!value || typeof value !== 'object') {
    throw new TypeError('expected a point object with numeric x and y')
  }
  const candidate = value as { x?: unknown; y?: unknown }
  const x = Number(candidate.x)
  const y = Number(candidate.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new TypeError('point needs finite numeric x and y')
  }
  return { x: Math.round(x), y: Math.round(y) }
}

/** Stable string key for a point, used as a connectivity node identity. */
export function pointKey(point: Point): string {
  return `${point.x},${point.y}`
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

export function addPoints(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y }
}

/**
 * Rotate a point clockwise on screen (y grows downwards).
 *
 * Results are normalized so a quarter turn never yields `-0`, which would
 * survive into serialized JSON and make two equal designs compare unequal.
 */
export function rotatePoint(point: Point, rotation: number): Point {
  const clean = (value: number): number => (value === 0 ? 0 : value)
  switch (normalizeRotation(rotation)) {
    case 0:
      return { x: clean(point.x), y: clean(point.y) }
    case 90:
      return { x: clean(-point.y), y: clean(point.x) }
    case 180:
      return { x: clean(-point.x), y: clean(-point.y) }
    case 270:
      return { x: clean(point.y), y: clean(-point.x) }
    default:
      throw new RangeError(`unsupported rotation: ${rotation}`)
  }
}

/**
 * Mirror a point in its own frame. `x` flips across the x axis (vertically),
 * `y` flips across the y axis (horizontally).
 */
export function mirrorPoint(point: Point, mirror: Mirror | string): Point {
  const clean = (value: number): number => (value === 0 ? 0 : value)
  switch (normalizeMirror(mirror)) {
    case 'x':
      return { x: clean(point.x), y: clean(-point.y) }
    case 'y':
      return { x: clean(-point.x), y: clean(point.y) }
    default:
      return { x: clean(point.x), y: clean(point.y) }
  }
}

export function normalizeRotation(rotation: unknown): Rotation {
  const value = Number(rotation ?? 0)
  if (!(ROTATIONS as readonly number[]).includes(value)) {
    throw new RangeError(`rotation must be one of ${ROTATIONS.join(', ')}, got ${String(rotation)}`)
  }
  return value as Rotation
}

export function normalizeMirror(mirror: unknown): Mirror {
  const key = String(mirror ?? 'none').toLowerCase()
  const value = MIRROR_ALIASES.get(key)
  if (!value) {
    throw new RangeError(`mirror must be one of ${MIRRORS.join(', ')}, got ${String(mirror)}`)
  }
  return value
}

/** A placed part, reduced to the fields that decide pin geometry. */
export interface Placement {
  at: Point
  rotation?: number
  mirror?: Mirror | string
}

/** Resolve a symbol-space pin offset to an absolute sheet position. */
export function placePin(pinAt: Point, placement: Placement): Point {
  const mirrored = mirrorPoint(pinAt, placement.mirror ?? 'none')
  const rotated = rotatePoint(mirrored, placement.rotation ?? 0)
  const origin = normalizePoint(placement.at)
  return { x: origin.x + rotated.x, y: origin.y + rotated.y }
}

/**
 * True when the point lies strictly between the segment ends. Used to decide
 * whether a junction or a wire end taps into the middle of another wire.
 */
export function isOnSegmentInterior(point: Point, a: Point, b: Point): boolean {
  const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)
  if (cross !== 0) return false
  if (point.x < Math.min(a.x, b.x) || point.x > Math.max(a.x, b.x)) return false
  if (point.y < Math.min(a.y, b.y) || point.y > Math.max(a.y, b.y)) return false
  return !samePoint(point, a) && !samePoint(point, b)
}

/** True when the segment is axis aligned and non-zero. */
export function isOrthogonalSegment(a: Point, b: Point): boolean {
  if (samePoint(a, b)) return false
  return a.x === b.x || a.y === b.y
}

/** Manhattan length of a segment, in ticks. */
export function segmentLength(a: Point, b: Point): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

/**
 * Route an orthogonal connection between two points, horizontal first.
 *
 * @returns one or two segments; empty when the points coincide
 */
export function routeOrthogonal(a: Point, b: Point): Array<[Point, Point]> {
  if (samePoint(a, b)) return []
  if (a.x === b.x || a.y === b.y) return [[{ ...a }, { ...b }]]
  const corner: Point = { x: b.x, y: a.y }
  return [
    [{ ...a }, corner],
    [corner, { ...b }],
  ]
}
