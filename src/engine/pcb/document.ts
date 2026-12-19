/**
 * The PCB document: a second, independent design document next to the
 * schematic. A footprint stores its pads as offsets from the footprint origin,
 * mirroring how the schematic stores pins relative to a placed part, so moving
 * a footprint moves its copper without rewriting every pad.
 *
 * Every coordinate is an integer tick of 0.01 inch. As with the schematic the
 * document is plain data: edits return new values and canonical serialization
 * makes equal documents byte-identical.
 *
 * @module protean/engine/pcb/document
 */

import { normalizePoint, type Point } from '../geometry.ts'
import type { DesignProblem } from '../design.ts'
import { DesignError, compareNatural } from '../util.ts'

/** Format version written into every PCB document. */
export const PCB_VERSION = 1

/** Default board in ticks: 10 by 8 inch. */
export const DEFAULT_PCB_BOARD: Readonly<PcbBoard> = Object.freeze({
  width: 1000,
  height: 800,
})

/** Copper layers a two-sided board supports. */
export const PCB_LAYERS = Object.freeze(['top', 'bottom'] as const)

export type PcbLayer = (typeof PCB_LAYERS)[number]

/** Pad copper shapes the design rule check and the renderer understand. */
export const PAD_SHAPES = Object.freeze(['rect', 'circle'] as const)

export type PadShape = (typeof PAD_SHAPES)[number]

export interface PcbBoard {
  /** Board width in ticks. */
  width: number
  /** Board height in ticks. */
  height: number
}

export interface PcbPadSize {
  /** Copper width in ticks; a `circle` pad uses this as its diameter. */
  w: number
  /** Copper height in ticks; a `circle` pad keeps it for documentation. */
  h: number
}

export interface PcbPad {
  /** Pad id, unique within its footprint. */
  id: string
  /** Pad centre offset from the footprint origin, in ticks. */
  at: Point
  size: PcbPadSize
  layer: PcbLayer
  shape: PadShape
  /**
   * True when this is a plated through-hole pad: its copper spans both layers.
   * Absent on a surface-mount pad, so old documents keep their bytes.
   */
  throughHole?: boolean
  /** Finished drill diameter in ticks; only meaningful on a through-hole pad. */
  drill?: number
  /** Net this pad belongs to; absent means the net is unknown. */
  net?: string
}

export interface PcbFootprint {
  /** Reference designator, unique within the board. */
  ref: string
  /** Footprint origin in board coordinates. */
  at: Point
  pads: PcbPad[]
}

export interface PcbTrack {
  /** Track id, unique within the board. */
  id: string
  layer: PcbLayer
  /** Segment start in board coordinates; canonical documents order a before b. */
  a: Point
  b: Point
  /** Copper width in ticks. */
  width: number
  /** Net this track belongs to; absent means the net is unknown. */
  net?: string
}

export interface PcbVia {
  /** Via centre in board coordinates. */
  at: Point
  /** Finished drill diameter in ticks. */
  drill: number
  /** Annular pad diameter in ticks. */
  pad: number
  /** A two-layer board only routes vias from top to bottom. */
  from: 'top'
  to: 'bottom'
  /** Net this via belongs to; absent means the net is unknown. */
  net?: string
}

export interface PcbDesign {
  version: number
  board: PcbBoard
  footprints: PcbFootprint[]
  tracks: PcbTrack[]
  vias: PcbVia[]
}

/** A pad resolved to absolute board coordinates. */
export interface ResolvedPad {
  ref: string
  id: string
  at: Point
  size: PcbPadSize
  layer: PcbLayer
  shape: PadShape
  /** True when the pad's copper spans both layers. */
  throughHole?: boolean
  /** Finished drill diameter in ticks; copied from the pad when present. */
  drill?: number
  /** Net the pad belongs to; absent means the net is unknown. */
  net?: string
}

/** Structural problem in a PCB document; same shape as a design problem. */
export type PcbProblem = DesignProblem

/** Create an empty PCB document. */
export function createPcb(options: { board?: Partial<PcbBoard> } = {}): PcbDesign {
  const board = { ...DEFAULT_PCB_BOARD, ...(options.board ?? {}) }
  for (const key of ['width', 'height'] as const) {
    if (typeof board[key] !== 'number' || !Number.isFinite(board[key]) || Math.round(board[key]) <= 0) {
      throw new DesignError(`board.${key} must be a positive number of ticks after rounding`)
    }
    board[key] = Math.round(board[key])
  }
  return {
    version: PCB_VERSION,
    board,
    footprints: [],
    tracks: [],
    vias: [],
  }
}

/**
 * Deep copy a PCB document. Structured clone keeps documents disposable
 * between edits without sharing arrays.
 */
export function clonePcb<T extends PcbDesign>(pcb: T): T {
  return structuredClone(pcb)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLayer(value: unknown): value is PcbLayer {
  return value === 'top' || value === 'bottom'
}

function isPadShape(value: unknown): value is PadShape {
  return value === 'rect' || value === 'circle'
}

/** Resolve one pad of a footprint to its absolute board position. */
export function placePad(footprint: PcbFootprint, pad: PcbPad): Point {
  const origin = normalizePoint(footprint.at)
  const offset = normalizePoint(pad.at)
  return { x: origin.x + offset.x, y: origin.y + offset.y }
}

/**
 * Resolve one footprint pad to board coordinates. The pad's net is copied
 * through, so callers that reason about copper ownership see it.
 */
export function resolvePad(footprint: PcbFootprint, pad: PcbPad): ResolvedPad {
  return {
    ref: footprint.ref,
    id: pad.id,
    at: placePad(footprint, pad),
    size: { ...pad.size },
    layer: pad.layer,
    shape: pad.shape,
    // Optional fields are copied only when the pad declares them, so resolving
    // a legacy surface-mount pad never invents a hole.
    ...(pad.throughHole === undefined ? {} : { throughHole: pad.throughHole }),
    ...(pad.drill === undefined ? {} : { drill: pad.drill }),
    ...(pad.net === undefined ? {} : { net: pad.net }),
  }
}

/** Every pad of every footprint, resolved to board coordinates. */
export function listPads(pcb: PcbDesign): ResolvedPad[] {
  const pads: ResolvedPad[] = []
  for (const footprint of pcb.footprints) {
    for (const pad of footprint.pads) {
      pads.push(resolvePad(footprint, pad))
    }
  }
  return pads
}

/**
 * Structural validation. Copper clearance, connectivity and board fit are not
 * checked here; see the design rule check for that.
 */
export function validatePcb(input: unknown): { ok: boolean; problems: PcbProblem[] } {
  const problems: PcbProblem[] = []
  const report = (path: string, message: string): void => {
    problems.push({ path, message })
  }

  if (!isRecord(input)) {
    return { ok: false, problems: [{ path: '', message: 'pcb must be an object' }] }
  }
  const pcb = input

  if (pcb.version !== PCB_VERSION) {
    report('version', `expected ${PCB_VERSION}, got ${JSON.stringify(pcb.version)}`)
  }

  if (!isRecord(pcb.board)) {
    report('board', 'missing board size')
  } else {
    for (const key of ['width', 'height'] as const) {
      const value = pcb.board[key]
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) <= 0) {
        report(`board.${key}`, 'must be a positive number of ticks')
      }
    }
  }

  if (!Array.isArray(pcb.footprints)) {
    report('footprints', 'must be an array')
  } else {
    const seenRefs = new Set<string>()
    pcb.footprints.forEach((entry: unknown, index: number) => {
      const path = `footprints[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      const ref = entry.ref
      if (typeof ref !== 'string' || ref.length === 0) {
        report(`${path}.ref`, 'must be a non-empty string')
      } else if (seenRefs.has(ref)) {
        report(`${path}.ref`, `duplicate reference ${ref}`)
      } else {
        seenRefs.add(ref)
      }
      try {
        normalizePoint(entry.at)
      } catch (error) {
        report(`${path}.at`, (error as Error).message)
      }
      if (!Array.isArray(entry.pads)) {
        report(`${path}.pads`, 'must be an array')
        return
      }
      const seenPads = new Set<string>()
      entry.pads.forEach((pad: unknown, padIndex: number) => {
        const padPath = `${path}.pads[${padIndex}]`
        if (!isRecord(pad)) {
          report(padPath, 'must be an object')
          return
        }
        const id = pad.id
        if (typeof id !== 'string' || id.length === 0) {
          report(`${padPath}.id`, 'must be a non-empty string')
        } else if (seenPads.has(id)) {
          report(`${padPath}.id`, `duplicate pad id ${id}`)
        } else {
          seenPads.add(id)
        }
        try {
          normalizePoint(pad.at)
        } catch (error) {
          report(`${padPath}.at`, (error as Error).message)
        }
        const size = pad.size
        if (!isRecord(size)) {
          report(`${padPath}.size`, 'missing pad size')
        } else {
          for (const key of ['w', 'h'] as const) {
            const value = size[key]
            if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) <= 0) {
              report(`${padPath}.size.${key}`, 'must be a positive number of ticks')
            }
          }
        }
        if (!isLayer(pad.layer)) {
          report(`${padPath}.layer`, 'must be "top" or "bottom"')
        }
        if (!isPadShape(pad.shape)) {
          report(`${padPath}.shape`, 'must be "rect" or "circle"')
        }
        const net = pad.net
        if (net !== undefined && (typeof net !== 'string' || net.length === 0)) {
          report(`${padPath}.net`, 'must be a non-empty string when present')
        }
        const throughHole = pad.throughHole
        if (throughHole !== undefined && typeof throughHole !== 'boolean') {
          report(`${padPath}.throughHole`, 'must be a boolean when present')
        }
        const drill = pad.drill
        if (drill !== undefined && (typeof drill !== 'number' || !Number.isFinite(drill) || Math.round(drill) <= 0)) {
          report(`${padPath}.drill`, 'must be a positive number of ticks when present')
        }
      })
    })
  }

  if (!Array.isArray(pcb.tracks)) {
    report('tracks', 'must be an array')
  } else {
    const seenTracks = new Set<string>()
    pcb.tracks.forEach((entry: unknown, index: number) => {
      const path = `tracks[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      const id = entry.id
      if (typeof id !== 'string' || id.length === 0) {
        report(`${path}.id`, 'must be a non-empty string')
      } else if (seenTracks.has(id)) {
        report(`${path}.id`, `duplicate track id ${id}`)
      } else {
        seenTracks.add(id)
      }
      if (!isLayer(entry.layer)) {
        report(`${path}.layer`, 'must be "top" or "bottom"')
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
      if (a.x === b.x && a.y === b.y) {
        report(path, 'track must be a non-zero segment')
      }
      const width = entry.width
      if (typeof width !== 'number' || !Number.isFinite(width) || Math.round(width) <= 0) {
        report(`${path}.width`, 'must be a positive number of ticks')
      }
      const net = entry.net
      if (net !== undefined && (typeof net !== 'string' || net.length === 0)) {
        report(`${path}.net`, 'must be a non-empty string when present')
      }
    })
  }

  if (!Array.isArray(pcb.vias)) {
    report('vias', 'must be an array')
  } else {
    pcb.vias.forEach((entry: unknown, index: number) => {
      const path = `vias[${index}]`
      if (!isRecord(entry)) {
        report(path, 'must be an object')
        return
      }
      try {
        normalizePoint(entry.at)
      } catch (error) {
        report(`${path}.at`, (error as Error).message)
      }
      for (const key of ['drill', 'pad'] as const) {
        const value = entry[key]
        if (typeof value !== 'number' || !Number.isFinite(value) || Math.round(value) <= 0) {
          report(`${path}.${key}`, 'must be a positive number of ticks')
        }
      }
      if (entry.from !== 'top' || entry.to !== 'bottom') {
        report(path, 'via must connect top to bottom')
      }
      const net = entry.net
      if (net !== undefined && (typeof net !== 'string' || net.length === 0)) {
        report(`${path}.net`, 'must be a non-empty string when present')
      }
    })
  }

  return { ok: problems.length === 0, problems }
}

/** Validate and throw one {@link DesignError} describing every problem. */
export function assertPcb(input: unknown): PcbDesign {
  const { ok, problems } = validatePcb(input)
  if (!ok) {
    const detail = problems.map((entry) => `${entry.path}: ${entry.message}`).join('; ')
    throw new DesignError(`invalid pcb: ${detail}`)
  }
  return input as PcbDesign
}

/** Round a tick value and avoid `-0`, which would compare oddly in tests. */
function roundTick(value: unknown): number {
  const rounded = Math.round(Number(value))
  return rounded === 0 ? 0 : rounded
}

/** Normalize a point and drop `-0`, which `Math.round` can return. */
function cleanPoint(value: unknown): Point {
  const point = normalizePoint(value)
  return {
    x: point.x === 0 ? 0 : point.x,
    y: point.y === 0 ? 0 : point.y,
  }
}

function layerRank(layer: PcbLayer): number {
  return layer === 'top' ? 0 : 1
}

/**
 * Produce a copy with normalized values and a deterministic order. Two
 * documents with the same content serialize to the same bytes, which keeps
 * file diffs and agent comparisons meaningful.
 */
export function canonicalizePcb(pcb: PcbDesign): PcbDesign {
  const copy = clonePcb(pcb)
  copy.version = PCB_VERSION
  copy.board = {
    width: roundTick(copy.board?.width),
    height: roundTick(copy.board?.height),
  }
  copy.footprints = copy.footprints
    .map((footprint) => ({
      ref: String(footprint.ref),
      at: cleanPoint(footprint.at),
      pads: footprint.pads
        .map((pad) => ({
          id: String(pad.id),
          at: cleanPoint(pad.at),
          size: { w: roundTick(pad.size.w), h: roundTick(pad.size.h) },
          layer: pad.layer,
          shape: pad.shape,
          // Keep documents that never used a through hole byte-identical to
          // before: the field only appears when the caller supplied it.
          ...(pad.throughHole === undefined ? {} : { throughHole: pad.throughHole }),
          ...(pad.drill === undefined ? {} : { drill: roundTick(pad.drill) }),
          // Keep documents that never used nets byte-identical to before:
          // the field only appears when the caller supplied it.
          ...(pad.net === undefined ? {} : { net: pad.net }),
        }))
        .sort((a, b) => compareNatural(a.id, b.id)),
    }))
    .sort((a, b) => compareNatural(a.ref, b.ref))
  copy.tracks = copy.tracks
    .map((track) => {
      const a = cleanPoint(track.a)
      const b = cleanPoint(track.b)
      const ordered: [Point, Point] =
        a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a]
      return {
        id: String(track.id),
        layer: track.layer,
        a: ordered[0],
        b: ordered[1],
        width: roundTick(track.width),
        ...(track.net === undefined ? {} : { net: track.net }),
      }
    })
    .sort(
      (a, b) =>
        compareNatural(a.id, b.id) ||
        layerRank(a.layer) - layerRank(b.layer) ||
        a.a.x - b.a.x ||
        a.a.y - b.a.y,
    )
  copy.vias = copy.vias
    .map((via) => ({
      at: cleanPoint(via.at),
      drill: roundTick(via.drill),
      pad: roundTick(via.pad),
      from: 'top' as const,
      to: 'bottom' as const,
      ...(via.net === undefined ? {} : { net: via.net }),
    }))
    .sort(
      (a, b) =>
        a.at.x - b.at.x ||
        a.at.y - b.at.y ||
        a.drill - b.drill ||
        a.pad - b.pad ||
        compareNatural(a.net ?? '', b.net ?? ''),
    )
  return assertPcb(copy)
}

/**
 * Serialize a PCB document for storage. The output ends with a newline so
 * editors and diff tools treat it as a text file.
 */
export function serializePcb(pcb: PcbDesign): string {
  return `${JSON.stringify(canonicalizePcb(pcb), null, 2)}\n`
}

/** Parse a PCB document from text or a plain object, validating the structure. */
export function parsePcb(input: string | object): PcbDesign {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch (error) {
      throw new DesignError(`pcb is not valid JSON: ${(error as Error).message}`)
    }
  }
  return canonicalizePcb(assertPcb(value))
}
