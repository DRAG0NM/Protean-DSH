/**
 * PCB track routing.
 *
 * One connection at a time: resolve the two pads, describe the copper that is
 * already on the layer as obstacles, and let the layout module's orthogonal A*
 * router find a path. Re-using {@link routeOrthogonalAvoiding} is deliberate:
 * the schematic layout engine and the PCB engine search the same way, and a
 * router bug is fixed in one place.
 *
 * The router reasons about zero-width geometry, while copper has width and the
 * design rule check enforces an edge-to-edge clearance. The adapter therefore
 * inflates every obstacle by the copper half width it represents, plus the
 * required clearance, plus the half width of the track being routed. Net
 * semantics decide which copper is an obstacle: copper on the same known net
 * is one electrical node and may be joined, everything else must be cleared.
 *
 * @module protean/engine/pcb/route
 */

import { samePoint, type Point } from '../geometry.ts'
import {
  routeOrthogonalAvoiding,
  type Obstacle,
  type RouteRect,
} from '../layout/routing.ts'
import {
  clonePcb,
  listPads,
  type PcbDesign,
  type PcbLayer,
  type PcbTrack,
  type ResolvedPad,
} from './document.ts'
import { DEFAULT_PCB_RULES } from './drc.ts'

export interface PcbRouteOptions {
  /** Copper layer the new track is placed on. Default `'top'`. */
  layer?: PcbLayer
  /** Track width, in ticks. Default `2`. */
  width?: number
  /** Edge to edge clearance from other nets' copper, in ticks. */
  clearance?: number
  /** Router lattice pitch, in ticks. Default `10`. */
  grid?: number
  /** Extra cost of a bend, in ticks. Default `grid * 10`. */
  turnCost?: number
}

export interface PcbRouteResult {
  /** The document with the new tracks appended; the input is never modified. */
  pcb: PcbDesign
  tracks: PcbTrack[]
  failed: boolean
  reason?: 'same-position' | 'unreachable' | 'unknown-pad'
}

/** Default routed track width, in ticks: 20 mil, matching the rule check. */
const DEFAULT_TRACK_WIDTH = 2
/** Default router lattice pitch, in ticks. */
const DEFAULT_ROUTER_GRID = 10

function positiveTick(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback
  return Math.round(value)
}

function nonNegativeTick(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback
  return Math.round(value)
}

function integerAtLeast(value: number | undefined, fallback: number, minimum: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value)
  return rounded >= minimum ? rounded : fallback
}

/** True when both copper items declare the same, known net. */
function sameKnownNet(first: { net?: string }, second: { net?: string }): boolean {
  return first.net !== undefined && second.net !== undefined && first.net === second.net
}

/**
 * Axis-aligned track copper inflated to a rectangle, or a conservative
 * bounding rectangle for a diagonal track. The layout router has no
 * thick-segment obstacle, so an angled track is covered by its bounding box.
 */
function trackObstacle(track: PcbTrack, amount: number): RouteRect {
  return inflateRect(
    Math.min(track.a.x, track.b.x),
    Math.min(track.a.y, track.b.y),
    Math.max(track.a.x, track.b.x),
    Math.max(track.a.y, track.b.y),
    amount,
  )
}

function padObstacle(pad: ResolvedPad, amount: number): RouteRect {
  return inflateRect(
    pad.at.x - pad.size.w / 2,
    pad.at.y - pad.size.h / 2,
    pad.at.x + pad.size.w / 2,
    pad.at.y + pad.size.h / 2,
    amount,
  )
}

/** Grow a rectangle outward, rounding away from the copper so clearance is never lost. */
function inflateRect(x1: number, y1: number, x2: number, y2: number, amount: number): RouteRect {
  return {
    x1: Math.floor(x1 - amount),
    y1: Math.floor(y1 - amount),
    x2: Math.ceil(x2 + amount),
    y2: Math.ceil(y2 + amount),
  }
}

/** Allocate the next `t1`, `t2`, ... id that the document does not own yet. */
function createTrackIdAllocator(pcb: PcbDesign): () => string {
  const used = new Set(pcb.tracks.map((track) => track.id))
  return (): string => {
    let index = 1
    while (used.has(`t${index}`)) index += 1
    const id = `t${index}`
    used.add(id)
    return id
  }
}

/**
 * Route one pad-to-pad connection and append the resulting tracks.
 *
 * The generated track's `net` is the from pad's net when both ends declare the
 * same known net, and unknown otherwise: a route between two nets is not a
 * claim about ownership. Other copper on the same known net is not an
 * obstacle; when the route's net is unknown, every other copper item is.
 *
 * @param pcb the document to route on; it is not modified
 * @param from start pad as `{ ref, pad }`
 * @param to end pad as `{ ref, pad }`
 * @param options layer, width, clearance and router tuning
 */
export function routePcbConnection(
  pcb: PcbDesign,
  from: { ref: string; pad: string },
  to: { ref: string; pad: string },
  options: PcbRouteOptions = {},
): PcbRouteResult {
  const layer: PcbLayer = options.layer ?? 'top'
  const width = positiveTick(options.width, DEFAULT_TRACK_WIDTH)
  const clearance = nonNegativeTick(options.clearance, DEFAULT_PCB_RULES.minClearance)
  const grid = integerAtLeast(options.grid, DEFAULT_ROUTER_GRID, 1)
  const turnCost = nonNegativeTick(options.turnCost, grid * 10)

  const pads = listPads(pcb)
  const fromPad = pads.find((pad) => pad.ref === from.ref && pad.id === from.pad)
  const toPad = pads.find((pad) => pad.ref === to.ref && pad.id === to.pad)
  if (!fromPad || !toPad) {
    return { pcb, tracks: [], failed: true, reason: 'unknown-pad' }
  }
  if (samePoint(fromPad.at, toPad.at)) {
    return { pcb, tracks: [], failed: true, reason: 'same-position' }
  }
  const net =
    fromPad.net !== undefined && toPad.net !== undefined && fromPad.net === toPad.net
      ? fromPad.net
      : undefined

  // The router may touch an obstacle at its own endpoints only, so the two
  // pads being joined must stay out of the obstacle list even if their nets
  // differ from the route's net.
  const obstacles: Obstacle[] = []
  const padAmount = clearance + width / 2
  for (const pad of pads) {
    if (pad.layer !== layer) continue
    if (pad === fromPad || pad === toPad) continue
    if (sameKnownNet(pad, { net })) continue
    obstacles.push(padObstacle(pad, padAmount))
  }
  for (const track of pcb.tracks) {
    if (track.layer !== layer) continue
    if (sameKnownNet(track, { net })) continue
    obstacles.push(trackObstacle(track, track.width / 2 + clearance + width / 2))
  }

  const path = routeOrthogonalAvoiding(fromPad.at, toPad.at, obstacles, { grid, turnCost })
  if (!path || path.length < 2) {
    return { pcb, tracks: [], failed: true, reason: 'unreachable' }
  }

  const allocateId = createTrackIdAllocator(pcb)
  const tracks: PcbTrack[] = []
  for (let index = 0; index + 1 < path.length; index += 1) {
    const a = path[index] as Point
    const b = path[index + 1] as Point
    tracks.push({
      id: allocateId(),
      layer,
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      width,
      ...(net === undefined ? {} : { net }),
    })
  }
  const next = clonePcb(pcb)
  next.tracks.push(...tracks)
  return { pcb: next, tracks, failed: false }
}
