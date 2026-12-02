/**
 * Edit operations.
 *
 * Every operation takes a design and returns a *new* one, so a caller can hold
 * the previous document, diff it, or undo by discarding the result. No
 * operation mutates its input, and no operation validates the whole document
 * afterwards: the caller decides when to check.
 *
 * @module protean/engine/edits
 */

import {
  isOnSegmentInterior,
  normalizeMirror,
  normalizePoint,
  normalizeRotation,
  pointKey,
  routeOrthogonal,
  samePoint,
  type Mirror,
  type Point,
  type Rotation,
} from './geometry.ts'
import {
  cloneDesign,
  findPart,
  listPins,
  nextRef,
  partPin,
  type Design,
  type DesignPart,
} from './design.ts'
import { getSymbol } from './symbols.ts'
import { DesignError } from './util.ts'
import { deriveNetlist } from './nets.ts'

/** Specification accepted by {@link addPart}. */
export interface AddPartSpec {
  symbol: string
  at: Point | { x: number; y: number }
  ref?: string
  value?: string
  rotation?: Rotation | number
  mirror?: Mirror | string
  properties?: Record<string, string>
}

/** A pin addressed by its part reference and pin designator. */
export interface PinRef {
  ref: string
  pin: string | number
}

export interface AddPartResult {
  design: Design
  ref: string
}

export interface WireResult {
  design: Design
  wires: string[]
  junctions: Point[]
}

/** Allocate a wire id that does not collide with existing ones. */
export function nextWireId(design: Design): string {
  const used = new Set(design.wires.map((wire) => wire.id))
  let index = 1
  while (used.has(`w${index}`)) index += 1
  return `w${index}`
}

/** Add a part and return the new document with the allocated reference. */
export function addPart(design: Design, spec: AddPartSpec): AddPartResult {
  const symbol = getSymbol(spec.symbol)
  const ref = spec.ref ?? nextRef(design, symbol.name)
  if (design.parts.some((part) => part.ref === ref)) {
    throw new DesignError(`reference ${ref} is already used on this sheet`)
  }
  const part: DesignPart = {
    ref,
    symbol: symbol.name,
    at: normalizePoint(spec.at),
    rotation: normalizeRotation(spec.rotation ?? 0),
    mirror: normalizeMirror(spec.mirror ?? 'none'),
    value: String(spec.value ?? ''),
    properties: { ...(spec.properties ?? {}) },
  }
  const next = cloneDesign(design)
  next.parts.push(part)
  return { design: next, ref }
}

/** Move a part's origin to an absolute point. */
export function movePart(design: Design, ref: string, at: Point): Design {
  const next = cloneDesign(design)
  const part = findPart(next, ref)
  part.at = normalizePoint(at)
  return next
}

/** Rotate a part by 90 degrees clockwise, `steps` times. */
export function rotatePart(design: Design, ref: string, steps = 1): Design {
  const next = cloneDesign(design)
  const part = findPart(next, ref)
  const current = normalizeRotation(part.rotation ?? 0)
  part.rotation = (((current + 90 * steps) % 360) + 360) % 360 as Rotation
  return next
}

/** Set a part's mirror mode. */
export function mirrorPart(design: Design, ref: string, mirror: Mirror | string): Design {
  const next = cloneDesign(design)
  const part = findPart(next, ref)
  part.mirror = normalizeMirror(mirror)
  return next
}

/** Set the value printed on the sheet. */
export function setPartValue(design: Design, ref: string, value: string): Design {
  const next = cloneDesign(design)
  const part = findPart(next, ref)
  part.value = String(value)
  return next
}

/** Merge properties onto a part; a `null` value removes the key. */
export function setPartProperties(
  design: Design,
  ref: string,
  properties: Record<string, string | null>,
): Design {
  const next = cloneDesign(design)
  const part = findPart(next, ref)
  for (const [key, value] of Object.entries(properties)) {
    if (value === null) delete part.properties[key]
    else part.properties[key] = String(value)
  }
  return next
}

/**
 * Delete a part and every wire that ended on one of its pins. Unguarded wires
 * would otherwise be left floating at the old pin position.
 */
export function deletePart(design: Design, ref: string): Design {
  const part = findPart(design, ref)
  const symbol = getSymbol(part.symbol)
  const pinKeys = new Set(
    symbol.pins.map((entry) => pointKey(partPin(part, entry.id).at)),
  )
  const next = cloneDesign(design)
  next.parts = next.parts.filter((entry) => entry.ref !== ref)
  next.wires = next.wires.filter(
    (wire) => !pinKeys.has(pointKey(wire.a)) && !pinKeys.has(pointKey(wire.b)),
  )
  return next
}

/** Add a single orthogonal wire segment. */
export function addWire(design: Design, a: Point, b: Point): { design: Design; id: string } {
  const start = normalizePoint(a)
  const end = normalizePoint(b)
  if (samePoint(start, end)) throw new DesignError('a wire needs two different points')
  if (start.x !== end.x && start.y !== end.y) {
    throw new DesignError('a wire must be horizontal or vertical')
  }
  const id = nextWireId(design)
  const next = cloneDesign(design)
  next.wires.push({ id, a: start, b: end })
  return { design: next, id }
}

/** Remove a wire by id. */
export function deleteWire(design: Design, id: string): Design {
  const next = cloneDesign(design)
  const before = next.wires.length
  next.wires = next.wires.filter((wire) => wire.id !== id)
  if (next.wires.length === before) throw new DesignError(`no wire with id ${JSON.stringify(id)}`)
  return next
}

/** Add a junction dot. Adding a junction twice is a no-op. */
export function addJunction(design: Design, at: Point): Design {
  const point = normalizePoint(at)
  if (design.junctions.some((entry) => samePoint(entry, point))) return design
  const next = cloneDesign(design)
  next.junctions.push(point)
  return next
}

/** Attach a net label to a point. */
export function addLabel(design: Design, net: string, at: Point): Design {
  const name = String(net ?? '').trim()
  if (!name) throw new DesignError('a label needs a non-empty net name')
  const point = normalizePoint(at)
  const next = cloneDesign(design)
  next.labels = next.labels.filter((entry) => !samePoint(entry.at, point))
  next.labels.push({ net: name, at: point })
  return next
}

/**
 * Connect two points with orthogonal wires, adding junctions where a new wire
 * would otherwise pass over an existing one.
 */
export function connectPoints(design: Design, from: Point, to: Point): WireResult {
  const start = normalizePoint(from)
  const end = normalizePoint(to)
  if (samePoint(start, end)) throw new DesignError('cannot connect a point to itself')

  const routed = routeOrthogonal(start, end)
  if (routed.length === 0) return { design, wires: [], junctions: [] }

  const existing = design.wires.map((wire) => ({ ...wire }))
  let next = design
  const wireIds: string[] = []
  for (const [a, b] of routed) {
    const added = addWire(next, a, b)
    next = added.design
    wireIds.push(added.id)
  }

  const junctions: Point[] = []
  const candidates: Point[] = []
  for (const [a, b] of routed) {
    candidates.push(a, b)
  }
  for (const point of candidates) {
    const onEnd = existing.some(
      (wire) => pointKey(wire.a) === pointKey(point) || pointKey(wire.b) === pointKey(point),
    )
    if (onEnd) continue
    const onInterior = existing.some((wire) => isOnSegmentInterior(point, wire.a, wire.b))
    if (!onInterior) continue
    if (next.junctions.some((entry) => samePoint(entry, point))) continue
    next = addJunction(next, point)
    junctions.push({ ...point })
  }

  return { design: next, wires: wireIds, junctions }
}

/**
 * Connect two pins. When the pins already share a net the document is returned
 * unchanged, so calling this twice is safe.
 */
export function connectPins(
  design: Design,
  from: PinRef,
  to: PinRef,
): WireResult & { alreadyConnected: boolean } {
  const fromPart = findPart(design, from.ref)
  const toPart = findPart(design, to.ref)
  const fromPin = partPin(fromPart, from.pin)
  const toPin = partPin(toPart, to.pin)

  const netlist = deriveNetlist(design)
  const fromNet = netlist.pins.find((pin) => pin.ref === fromPin.ref && pin.pin === fromPin.pin)?.net
  const toNet = netlist.pins.find((pin) => pin.ref === toPin.ref && pin.pin === toPin.pin)?.net
  if (fromNet !== null && fromNet !== undefined && fromNet === toNet) {
    return { design, wires: [], junctions: [], alreadyConnected: true }
  }

  const result = connectPoints(design, fromPin.at, toPin.at)
  return { ...result, alreadyConnected: false }
}

/** Re-point every part reference through a rename, updating all references. */
export function renamePart(design: Design, from: string, to: string): Design {
  const next = cloneDesign(design)
  const part = findPart(next, from)
  if (from === to) return next
  if (next.parts.some((entry) => entry.ref === to)) {
    throw new DesignError(`reference ${to} is already used on this sheet`)
  }
  part.ref = to
  return next
}

/** Every pin position, for callers routing around existing geometry. */
export function occupiedPoints(design: Design): Point[] {
  return listPins(design).map((pin) => pin.at)
}
