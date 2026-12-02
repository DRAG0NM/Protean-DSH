/**
 * Import a schematic design as a PCB document.
 *
 * The schematic is the source of truth for what parts exist and how they are
 * connected; the PCB is a second document that adds physical footprints. This
 * module is that bridge: every part becomes a footprint, every symbol pin
 * becomes a pad, and each pad inherits the net the netlist derive step gives
 * its pin. Power flags are symbols rather than purchasable parts, so they are
 * skipped and reported instead of becoming footprints.
 *
 * Pad positions are footprint-relative, matching the PCB document model. The
 * grid is deliberately simple and deterministic: parts are sorted by reference
 * designator and packed left to right, top to bottom, so the same schematic
 * always produces the same board regardless of document array order.
 *
 * @module protean/engine/pcb/import
 */

import type { Point } from '../geometry.ts'
import type { Design, DesignPart } from '../design.ts'
import { deriveNetlist } from '../nets.ts'
import { getSymbol } from '../symbols.ts'
import { compareNatural } from '../util.ts'
import {
  createPcb,
  DEFAULT_PCB_BOARD,
  type PcbBoard,
  type PcbDesign,
  type PcbFootprint,
  type PcbPad,
} from './document.ts'

export interface PcbFromDesignOptions {
  /** Board size override; each explicit dimension wins over the automatic one. */
  board?: Partial<PcbBoard>
  /** How many footprint columns the placement grid uses. Default `4`. */
  columns?: number
  /** Footprint centre spacing on the placement grid, in ticks. Default `200`. */
  pitch?: number
  /** Pad spacing inside one footprint, in ticks. Default `60`. */
  padPitch?: number
  /** Side length of the square pads, in ticks. Default `30`. */
  padSize?: number
}

export interface PcbFromDesignResult {
  pcb: PcbDesign
  /** References that were not turned into footprints (power flags and the like). */
  skipped: string[]
  /** Pins with no net, formatted as `R1.2`. */
  unconnected: string[]
}

/** Default placement columns. */
const DEFAULT_COLUMNS = 4
/** Default footprint centre spacing, in ticks. */
const DEFAULT_PITCH = 200
/** Default pad spacing inside a footprint, in ticks. */
const DEFAULT_PAD_PITCH = 60
/** Default square pad side, in ticks. */
const DEFAULT_PAD_SIZE = 30
/** Automatic board sizes are rounded up to this tick grid. */
const BOARD_GRID = 10

interface FootprintPlan {
  part: DesignPart
  pads: PcbPad[]
  halfWidth: number
  halfHeight: number
}

function roundTick(value: number): number {
  const rounded = Math.round(value)
  return rounded === 0 ? 0 : rounded
}

function positiveInteger(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value)
  return rounded >= 1 ? rounded : fallback
}

function positiveTick(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback
  return Math.round(value)
}

function pinKey(ref: string, pin: string): string {
  return `${ref}\u0000${pin}`
}

/**
 * Pad offsets for `count` pins, in footprint coordinates.
 *
 * Two pins or fewer sit side by side like a through-hole resistor. More pins
 * use a two-column DIP arrangement: the first half of the symbol's pins form
 * the left column, the rest the right one, each column centred vertically.
 */
function padOffsets(count: number, padPitch: number): Point[] {
  if (count <= 1) return [{ x: 0, y: 0 }]
  if (count === 2) {
    const half = padPitch / 2
    return [
      { x: -half, y: 0 },
      { x: half, y: 0 },
    ]
  }
  const leftCount = Math.ceil(count / 2)
  const rightCount = count - leftCount
  const offsets: Point[] = []
  for (let index = 0; index < leftCount; index += 1) {
    offsets.push({ x: -padPitch, y: (index - (leftCount - 1) / 2) * padPitch })
  }
  for (let index = 0; index < rightCount; index += 1) {
    offsets.push({ x: padPitch, y: (index - (rightCount - 1) / 2) * padPitch })
  }
  return offsets
}

function footprintExtent(pads: PcbPad[]): { halfWidth: number; halfHeight: number } {
  let halfWidth = 0
  let halfHeight = 0
  for (const pad of pads) {
    halfWidth = Math.max(halfWidth, Math.abs(pad.at.x) + pad.size.w / 2)
    halfHeight = Math.max(halfHeight, Math.abs(pad.at.y) + pad.size.h / 2)
  }
  return { halfWidth: Math.ceil(halfWidth), halfHeight: Math.ceil(halfHeight) }
}

/** An explicit board dimension wins; otherwise fit the content, never below the default. */
function boardDimension(explicit: number | undefined, needed: number, fallback: number): number {
  if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit > 0) {
    return Math.max(1, Math.round(explicit))
  }
  return Math.ceil(Math.max(needed, fallback) / BOARD_GRID) * BOARD_GRID
}

/**
 * Build a PCB document from a schematic design.
 *
 * The result is deterministic: parts are ordered by reference designator, pad
 * order follows the symbol pin order and nothing reads the clock.
 *
 * @param design the schematic to import
 * @param options placement and pad geometry overrides
 */
export function pcbFromDesign(
  design: Design,
  options: PcbFromDesignOptions = {},
): PcbFromDesignResult {
  const columns = positiveInteger(options.columns, DEFAULT_COLUMNS)
  const pitch = positiveTick(options.pitch, DEFAULT_PITCH)
  const padPitch = positiveTick(options.padPitch, DEFAULT_PAD_PITCH)
  const padSize = positiveTick(options.padSize, DEFAULT_PAD_SIZE)

  const netlist = deriveNetlist(design)
  const netOfPin = new Map<string, string | null>()
  for (const pin of netlist.pins) netOfPin.set(pinKey(pin.ref, pin.pin), pin.net)

  const parts = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  const skipped: string[] = []
  const unconnected: string[] = []
  const plans: FootprintPlan[] = []

  for (const part of parts) {
    const symbol = getSymbol(part.symbol)
    if (symbol.power !== undefined || symbol.excludeFromBom === true) {
      skipped.push(part.ref)
      continue
    }
    const offsets = padOffsets(symbol.pins.length, padPitch)
    const pads: PcbPad[] = symbol.pins.map((pin, index) => {
      const net = netOfPin.get(pinKey(part.ref, pin.id)) ?? null
      if (net === null) unconnected.push(`${part.ref}.${pin.id}`)
      const offset = offsets[index] ?? { x: 0, y: 0 }
      return {
        id: pin.id,
        at: { x: roundTick(offset.x), y: roundTick(offset.y) },
        size: { w: padSize, h: padSize },
        layer: 'top' as const,
        shape: 'rect' as const,
        ...(net === null ? {} : { net }),
      }
    })
    const extent = footprintExtent(pads)
    plans.push({ part, pads, halfWidth: extent.halfWidth, halfHeight: extent.halfHeight })
  }

  // Every footprint is placed inside the same global extent so no origin math
  // depends on which part happens to be largest.
  const maxHalfWidth = plans.reduce((max, plan) => Math.max(max, plan.halfWidth), 0)
  const maxHalfHeight = plans.reduce((max, plan) => Math.max(max, plan.halfHeight), 0)
  const margin = pitch
  const firstX = margin + maxHalfWidth
  const firstY = margin + maxHalfHeight
  const columnsUsed = Math.min(columns, Math.max(1, plans.length))
  const rows = plans.length === 0 ? 0 : Math.ceil(plans.length / columns)
  const neededWidth =
    plans.length === 0 ? 0 : margin * 2 + maxHalfWidth * 2 + (columnsUsed - 1) * pitch
  const neededHeight =
    plans.length === 0 ? 0 : margin * 2 + maxHalfHeight * 2 + (rows - 1) * pitch

  const board: PcbBoard = {
    width: boardDimension(options.board?.width, neededWidth, DEFAULT_PCB_BOARD.width),
    height: boardDimension(options.board?.height, neededHeight, DEFAULT_PCB_BOARD.height),
  }
  const pcb = createPcb({ board })
  plans.forEach((plan, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const footprint: PcbFootprint = {
      ref: plan.part.ref,
      at: { x: roundTick(firstX + column * pitch), y: roundTick(firstY + row * pitch) },
      pads: plan.pads,
    }
    pcb.footprints.push(footprint)
  })

  return { pcb, skipped, unconnected }
}
