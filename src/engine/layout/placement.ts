/**
 * Automatic placement.
 *
 * Placement decides where a symbol sits; wires are derived from pins, so the
 * natural order is place first and route afterwards. The packer is deliberately
 * simple: parts are ordered by the connectivity the sheet already implies
 * (existing wiring is the only evidence that two parts belong next to each
 * other), then packed left to right, top to bottom on a shelf grid.
 *
 * Determinism matters more than optimality here. Re-running placement on an
 * unchanged document must produce the same sheet, otherwise every diff is
 * noise, so ties are broken by reference designator and nothing reads time.
 *
 * Only symbol bodies are packed. Pins stick out of a body and are allowed to
 * overhang the gap between neighbours; what must never happen is two bodies on
 * top of each other.
 *
 * @module protean/engine/layout/placement
 */

import { cloneDesign, type Design, type DesignPart } from '../design.ts'
import { placePin, type Point } from '../geometry.ts'
import { deriveNetlist } from '../nets.ts'
import { getSymbol } from '../symbols.ts'
import { compareNatural, DesignError } from '../util.ts'

/** Axis-aligned body box of a placed part, in sheet ticks. */
export interface BodyBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Two parts whose bodies intersect; references are in document order. */
export interface BodyOverlap {
  a: string
  b: string
}

/** Options for {@link autoPlace}. Every length is in ticks. */
export interface AutoPlaceOptions {
  /** Grid pitch that part origins snap to. Default `10`, i.e. 100 mil. */
  grid?: number
  /** Clear space kept between neighbouring bodies. Default `100` (one inch). */
  spacing?: number
  /** Space kept between the bodies and the sheet border. Default one grid step. */
  margin?: number
  /**
   * Keep existing wires, junctions and labels. Off by default because a wire
   * was routed to the old pin positions and would silently mean a different
   * connection after the move.
   */
  keepWiring?: boolean
}

/** The four corners of a symbol body in symbol space. */
function bodyCorners(part: DesignPart): Point[] {
  const { x1, y1, x2, y2 } = getSymbol(part.symbol).body
  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ]
}

function boundsOf(points: Point[]): BodyBounds {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const point of points) {
    if (point.x < minX) minX = point.x
    if (point.y < minY) minY = point.y
    if (point.x > maxX) maxX = point.x
    if (point.y > maxY) maxY = point.y
  }
  return { minX, minY, maxX, maxY }
}

/** Body box of a part relative to its origin, i.e. before the part is moved. */
function localBounds(part: DesignPart): BodyBounds {
  const placement = { at: { x: 0, y: 0 }, rotation: part.rotation, mirror: part.mirror }
  return boundsOf(bodyCorners(part).map((corner) => placePin(corner, placement)))
}

/**
 * Axis-aligned body box of a placed part.
 *
 * Mirroring and rotation are applied the way `placePin` applies them, so the box
 * is the extent of the transformed corners, not the upright body scaled.
 */
export function partBounds(part: DesignPart): BodyBounds {
  return boundsOf(bodyCorners(part).map((corner) => placePin(corner, part)))
}

/**
 * Every pair of parts whose bodies intersect.
 *
 * Touching bodies are not reported: the packer keeps a clear gap anyway, and
 * "overlap" means a real collision rather than a shared edge that a user could
 * have drawn on purpose.
 */
export function findOverlaps(design: Design): BodyOverlap[] {
  const parts = design.parts
  const boxes = parts.map((part) => partBounds(part))
  const overlaps: BodyOverlap[] = []
  for (let i = 0; i < parts.length; i += 1) {
    for (let j = i + 1; j < parts.length; j += 1) {
      const first = boxes[i] as BodyBounds
      const second = boxes[j] as BodyBounds
      const intersects =
        first.minX < second.maxX &&
        second.minX < first.maxX &&
        first.minY < second.maxY &&
        second.minY < first.maxY
      if (intersects) {
        overlaps.push({ a: (parts[i] as DesignPart).ref, b: (parts[j] as DesignPart).ref })
      }
    }
  }
  return overlaps
}

/**
 * Natural reference order, but with parts that share existing wiring kept
 * together.
 *
 * Only nets that carry a wire count as evidence: pins of freshly created,
 * unplaced parts all sit at the origin and would otherwise claim to be one big
 * net. Within the chosen set, each next part is the one sharing the most nets
 * with the parts already placed, which turns each cluster into a short run on
 * the sheet.
 */
function orderForPlacement(design: Design): DesignPart[] {
  const sorted = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  if (design.wires.length === 0) return sorted

  const neighbours = new Map<string, Map<string, number>>()
  const link = (a: string, b: string): void => {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const counts = neighbours.get(from) ?? new Map<string, number>()
      counts.set(to, (counts.get(to) ?? 0) + 1)
      neighbours.set(from, counts)
    }
  }
  for (const net of deriveNetlist(design).nets) {
    if (net.wires.length === 0) continue
    const refs = [...new Set(net.pins.map((pin) => pin.ref))].sort(compareNatural)
    for (let i = 0; i < refs.length; i += 1) {
      for (let j = i + 1; j < refs.length; j += 1) {
        link(refs[i] as string, refs[j] as string)
      }
    }
  }

  const ordered: DesignPart[] = []
  const chosen = new Set<string>()
  while (ordered.length < sorted.length) {
    let best: DesignPart | undefined
    let bestScore = -1
    for (const part of sorted) {
      if (chosen.has(part.ref)) continue
      let score = 0
      const counts = neighbours.get(part.ref)
      if (counts) {
        for (const [other, count] of counts) {
          if (chosen.has(other)) score += count
        }
      }
      if (score > bestScore) {
        best = part
        bestScore = score
      }
    }
    if (!best) break
    chosen.add(best.ref)
    ordered.push(best)
  }
  return ordered
}

/** Round up to the next multiple of `step`, normalizing `-0` away. */
function snapUp(value: number, step: number): number {
  const snapped = Math.ceil(value / step) * step
  return snapped === 0 ? 0 : snapped
}

/** Validate an option that must be a whole, non-negative number of ticks. */
function wholeTicks(value: number, name: string, minimum: number): number {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be a finite number of ticks`)
  const rounded = Math.round(value)
  if (rounded < minimum) throw new RangeError(`${name} must be at least ${minimum}`)
  return rounded
}

/**
 * Place every part on a regular grid, returning a new design.
 *
 * Parts keep their rotation and mirror: placement chooses positions only, and
 * turning a symbol around would change what the drawing means. A design whose
 * bodies cannot all fit is an error rather than a half-placed sheet, because a
 * caller cannot tell the difference between "placed" and "placed where it
 * happened to fit".
 *
 * @throws DesignError when the parts do not fit on the sheet
 */
export function autoPlace(design: Design, options: AutoPlaceOptions = {}): Design {
  const grid = wholeTicks(options.grid ?? 10, 'grid', 1)
  const spacing = wholeTicks(options.spacing ?? 100, 'spacing', 0)
  const margin = wholeTicks(options.margin ?? grid, 'margin', 0)
  const sheetWidth = Math.round(Number(design.sheet.width))
  const sheetHeight = Math.round(Number(design.sheet.height))
  if (!(sheetWidth > 0) || !(sheetHeight > 0)) {
    throw new DesignError('sheet width and height must be positive ticks')
  }

  const next = cloneDesign(design)
  const byRef = new Map(next.parts.map((part) => [part.ref, part]))
  const limitX = sheetWidth - margin
  const limitY = sheetHeight - margin
  let cursorX = margin
  let shelfTop = margin
  let shelfBottom = margin

  // Pick the smallest grid-aligned origin that keeps the body inside
  // `[low, high]`, or `null` when no grid point does.
  const originIn = (low: number, high: number): number | null => {
    const origin = snapUp(low, grid)
    return origin <= high ? origin : null
  }
  const fitOnShelf = (
    bounds: BodyBounds,
    cursor: number,
    top: number,
  ): { origin: Point; right: number; bottom: number } | null => {
    const originY = originIn(top - bounds.minY, limitY - bounds.maxY)
    if (originY === null) return null
    const originX = originIn(Math.max(cursor - bounds.minX, margin - bounds.minX), limitX - bounds.maxX)
    if (originX === null) return null
    return {
      origin: { x: originX, y: originY },
      right: originX + bounds.maxX,
      bottom: originY + bounds.maxY,
    }
  }

  for (const orderedPart of orderForPlacement(design)) {
    const part = byRef.get(orderedPart.ref)
    if (!part) continue
    const bounds = localBounds(part)
    let spot = fitOnShelf(bounds, cursorX, shelfTop)
    if (!spot) {
      shelfTop = snapUp(shelfBottom + spacing, grid)
      shelfBottom = shelfTop
      cursorX = margin
      spot = fitOnShelf(bounds, cursorX, shelfTop)
    }
    if (!spot) {
      const size = `${bounds.maxX - bounds.minX} x ${bounds.maxY - bounds.minY}`
      throw new DesignError(
        `part ${part.ref} (${size} ticks) does not fit on the ${sheetWidth} x ${sheetHeight} tick sheet`,
      )
    }
    part.at = spot.origin
    cursorX = spot.right + spacing
    if (spot.bottom > shelfBottom) shelfBottom = spot.bottom
  }

  if (options.keepWiring !== true) {
    next.wires = []
    next.junctions = []
    next.labels = []
  }
  return next
}
