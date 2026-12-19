/**
 * The design document: a plain JSON object that is the single source of truth
 * for a schematic. Nothing in the engine mutates a design in place; edits
 * return a new document, which is what makes undo, diffing and concurrent
 * agent calls tractable.
 *
 * @module protean/engine/design
 */

import { DesignError, compareNatural } from './util.ts'
import {
  isOrthogonalSegment,
  normalizeMirror,
  normalizePoint,
  normalizeRotation,
  placePin,
  type Mirror,
  type Point,
  type Rotation,
} from './geometry.ts'
import { getSymbol, hasSymbol, type PinKind, type SymbolDefinition } from './symbols.ts'

/** Format version written into every design document. */
export const DESIGN_VERSION = 1

/** Default sheet in ticks: 11 by 8.5 inch, US Letter landscape. */
export const DEFAULT_SHEET: Readonly<Sheet> = Object.freeze({ width: 1100, height: 850 })

export interface Sheet {
  width: number
  height: number
}

export interface DesignPart {
  /** Reference designator, unique within the sheet. */
  ref: string
  /** Symbol library name. */
  symbol: string
  /** Part origin in ticks. */
  at: Point
  rotation: Rotation
  mirror: Mirror
  /** Value shown on the sheet; may be empty. */
  value: string
  /** Free-form part metadata such as tolerance or supplier code. */
  properties: Record<string, string>
}

export interface DesignWire {
  id: string
  a: Point
  b: Point
}

export interface DesignLabel {
  /** Net name this label assigns. */
  net: string
  /** Anchor point that must touch a wire or pin. */
  at: Point
}

export interface Design {
  version: number
  sheet: Sheet
  parts: DesignPart[]
  wires: DesignWire[]
  junctions: Point[]
  labels: DesignLabel[]
}

/** A pin resolved to sheet coordinates. */
export interface ResolvedPin {
  ref: string
  pin: string
  name: string
  kind: PinKind
  at: Point
}

export interface DesignProblem {
  path: string
  message: string
}

/** Create an empty design. */
export function createDesign(options: { sheet?: Partial<Sheet> } = {}): Design {
  const sheet = { ...DEFAULT_SHEET, ...(options.sheet ?? {}) }
  for (const key of ['width', 'height'] as const) {
    if (typeof sheet[key] !== 'number' || !Number.isFinite(sheet[key]) || Math.round(sheet[key]) <= 0) {
      throw new DesignError(`sheet.${key} must be a positive number of ticks after rounding`)
    }
    sheet[key] = Math.round(sheet[key])
  }
  return {
    version: DESIGN_VERSION,
    sheet,
    parts: [],
    wires: [],
    junctions: [],
    labels: [],
  }
}

/**
 * Deep copy a design. Structured clone keeps documents disposable between
 * edits without sharing arrays.
 */
export function cloneDesign<T extends Design>(design: T): T {
  return structuredClone(design)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Canonical symbol name for a part, or the raw name when unknown. */
export function partSymbolName(part: DesignPart): string {
  try {
    return getSymbol(part.symbol).name
  } catch {
    return String(part.symbol ?? '')
  }
}

function symbolOf(part: DesignPart): SymbolDefinition {
  return getSymbol(part.symbol)
}

/** Resolve one pin of a placed part to its absolute sheet position. */
export function partPin(part: DesignPart, pinId: string | number): ResolvedPin {
  const symbol = symbolOf(part)
  const match = symbol.pins.find((entry) => entry.id === String(pinId))
  if (!match) {
    throw new DesignError(
      `part ${part.ref} (${symbol.name}) has no pin ${pinId}; pins are ${symbol.pins
        .map((entry) => entry.id)
        .join(', ')}`,
    )
  }
  return {
    ref: part.ref,
    pin: match.id,
    name: match.name,
    kind: match.kind,
    at: placePin(match.at, part),
  }
}

/** Every pin of every part, resolved to sheet coordinates. */
export function listPins(design: Design): ResolvedPin[] {
  const pins: ResolvedPin[] = []
  for (const part of design.parts) {
    const symbol = symbolOf(part)
    for (const entry of symbol.pins) {
      pins.push({
        ref: part.ref,
        pin: entry.id,
        name: entry.name,
        kind: entry.kind,
        at: placePin(entry.at, part),
      })
    }
  }
  return pins
}

/** Find a part by reference designator. */
export function findPart(design: Design, ref: string): DesignPart {
  const part = design.parts.find((entry) => entry.ref === ref)
  if (!part) {
    const known = design.parts.map((entry) => entry.ref).join(', ') || 'none'
    throw new DesignError(`no part ${JSON.stringify(ref)} on the sheet; parts: ${known}`)
  }
  return part
}

/** Allocate the next free reference designator for a symbol. */
export function nextRef(design: Design, symbolName: string): string {
  const symbol = getSymbol(symbolName)
  const used = new Set(design.parts.map((entry) => entry.ref))
  let index = 1
  while (used.has(`${symbol.prefix}${index}`)) index += 1
  return `${symbol.prefix}${index}`
}

/**
 * Structural validation. Connectivity is not checked here; see the netlist and
 * rules modules for that.
 */
export function validateDesign(input: unknown): { ok: boolean; problems: DesignProblem[] } {
  const problems: DesignProblem[] = []
  const report = (path: string, message: string): void => {
    problems.push({ path, message })
  }

  if (!isRecord(input)) {
    return { ok: false, problems: [{ path: '', message: 'design must be an object' }] }
  }
  const design = input

  if (design.version !== DESIGN_VERSION) {
    report('version', `expected ${DESIGN_VERSION}, got ${JSON.stringify(design.version)}`)
  }

  if (!isRecord(design.sheet)) {
    report('sheet', 'missing sheet size')
  } else {
    for (const key of ['width', 'height'] as const) {
      const value = design.sheet[key]
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) <= 0) {
        report(`sheet.${key}`, 'must be a positive number of ticks')
      }
    }
  }

  if (!Array.isArray(design.parts)) {
    report('parts', 'must be an array')
  } else {
    const seen = new Set<string>()
    design.parts.forEach((entry: unknown, index: number) => {
      const path = `parts[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      const ref = entry.ref
      if (typeof ref !== 'string' || ref.length === 0) {
        report(`${path}.ref`, 'must be a non-empty string')
      } else if (seen.has(ref)) {
        report(`${path}.ref`, `duplicate reference ${ref}`)
      } else {
        seen.add(ref)
      }
      if (typeof entry.symbol !== 'string' || !hasSymbol(entry.symbol)) {
        report(`${path}.symbol`, `unknown symbol ${JSON.stringify(entry.symbol)}`)
      }
      try {
        normalizePoint(entry.at)
      } catch (error) {
        report(`${path}.at`, (error as Error).message)
      }
      try {
        normalizeRotation(entry.rotation ?? 0)
      } catch (error) {
        report(`${path}.rotation`, (error as Error).message)
      }
      try {
        normalizeMirror(entry.mirror ?? 'none')
      } catch (error) {
        report(`${path}.mirror`, (error as Error).message)
      }
    })
  }

  if (!Array.isArray(design.wires)) {
    report('wires', 'must be an array')
  } else {
    const seen = new Set<string>()
    design.wires.forEach((entry: unknown, index: number) => {
      const path = `wires[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      const id = entry.id
      if (typeof id !== 'string' || id.length === 0) {
        report(`${path}.id`, 'must be a non-empty string')
      } else if (seen.has(id)) {
        report(`${path}.id`, `duplicate wire id ${id}`)
      } else {
        seen.add(id)
      }
      let a: Point
      let b: Point
      try {
        a = normalizePoint(entry.a)
        b = normalizePoint(entry.b)
      } catch (error) {
        report(`${path}.a`, (error as Error).message)
        return
      }
      if (!isOrthogonalSegment(a, b)) {
        report(path, 'wire must be a non-zero horizontal or vertical segment')
      }
    })
  }

  for (const key of ['junctions', 'labels'] as const) {
    const list = design[key]
    if (!Array.isArray(list)) {
      report(key, 'must be an array')
      continue
    }
    list.forEach((entry: unknown, index: number) => {
      const path = `${key}[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      try {
        normalizePoint(key === 'labels' ? entry.at : entry)
      } catch (error) {
        report(key === 'labels' ? `${path}.at` : path, (error as Error).message)
      }
      if (key === 'labels' && (typeof entry.net !== 'string' || entry.net.length === 0)) {
        report(`${path}.net`, 'must be a non-empty string')
      }
    })
  }

  return { ok: problems.length === 0, problems }
}

/** Validate and throw one {@link DesignError} describing every problem. */
export function assertDesign(input: unknown): Design {
  const { ok, problems } = validateDesign(input)
  if (!ok) {
    const detail = problems.map((entry) => `${entry.path}: ${entry.message}`).join('; ')
    throw new DesignError(`invalid design: ${detail}`)
  }
  return input as Design
}

/**
 * Produce a copy with normalized values and a deterministic order. Two designs
 * with the same content serialize to the same bytes, which keeps file diffs
 * and agent comparisons meaningful.
 */
export function canonicalize(design: Design): Design {
  const copy = cloneDesign(design)
  copy.version = DESIGN_VERSION
  copy.sheet = {
    width: Math.round(Number(copy.sheet?.width ?? DEFAULT_SHEET.width)),
    height: Math.round(Number(copy.sheet?.height ?? DEFAULT_SHEET.height)),
  }
  copy.parts = copy.parts
    .map((part) => ({
      ref: part.ref,
      symbol: partSymbolName(part),
      at: normalizePoint(part.at),
      rotation: normalizeRotation(part.rotation ?? 0),
      mirror: normalizeMirror(part.mirror ?? 'none'),
      value: String(part.value ?? ''),
      properties: { ...(part.properties ?? {}) },
    }))
    .sort((a, b) => compareNatural(a.ref, b.ref))
  copy.wires = copy.wires
    .map((wire) => {
      const a = normalizePoint(wire.a)
      const b = normalizePoint(wire.b)
      const ordered: [Point, Point] = a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a]
      return { id: wire.id, a: ordered[0], b: ordered[1] }
    })
    .sort((a, b) => compareNatural(a.id, b.id))
  copy.junctions = copy.junctions
    .map((entry) => normalizePoint(entry))
    .sort((a, b) => a.y - b.y || a.x - b.x)
  copy.labels = copy.labels
    .map((entry) => ({ net: String(entry.net), at: normalizePoint(entry.at) }))
    .sort(
      (a, b) => a.at.y - b.at.y || a.at.x - b.at.x || (a.net < b.net ? -1 : a.net > b.net ? 1 : 0),
    )
  return assertDesign(copy)
}

/**
 * Serialize a design for storage. The output ends with a newline so editors and
 * diff tools treat it as a text file.
 */
export function serializeDesign(design: Design): string {
  return `${JSON.stringify(canonicalize(design), null, 2)}\n`
}

/** Parse a design from text or a plain object, validating the structure. */
export function parseDesign(input: string | object): Design {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch (error) {
      throw new DesignError(`design is not valid JSON: ${(error as Error).message}`)
    }
  }
  return canonicalize(assertDesign(value))
}

export interface DesignSummary {
  parts: number
  wires: number
  junctions: number
  labels: number
  sheet: string
}

/** A compact summary for tool output. */
export function summarizeDesign(design: Design): DesignSummary {
  return {
    parts: design.parts.length,
    wires: design.wires.length,
    junctions: design.junctions.length,
    labels: design.labels.length,
    sheet: `${design.sheet.width / 100} x ${design.sheet.height / 100} in`,
  }
}
