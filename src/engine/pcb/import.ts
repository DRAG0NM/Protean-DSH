/**
 * Import a schematic design as a PCB document.
 *
 * The schematic is the source of truth for what parts exist and how they are
 * connected; the PCB is a second document that adds physical footprints. This
 * module is that bridge: every physical part becomes a footprint from the real
 * package library, every symbol pin becomes a pad, and each pad inherits the
 * net the netlist derive step gives its pin. Power flags and simulation
 * stimuli are symbols rather than purchasable parts, so they are skipped and
 * reported instead of becoming footprints.
 *
 * Part positions are footprint origins, packed on a deterministic grid: parts
 * are sorted by reference designator and laid out left to right, top to bottom,
 * so the same schematic always produces the same board regardless of document
 * array order. A package can be overridden per reference designator or per
 * symbol, which is the escape hatch when the default package is not the one on
 * the real board.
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
} from './document.ts'
import {
  footprintFor,
  getPackage,
  packageForSymbol,
  type PackageDef,
} from './library.ts'

export interface PcbFromDesignOptions {
  /** Board size override; each explicit dimension wins over the automatic one. */
  board?: Partial<PcbBoard>
  /** How many footprint columns the placement grid uses. Default `4`. */
  columns?: number
  /** Footprint centre spacing on the placement grid, in ticks. Default `200`. */
  pitch?: number
  /**
   * Footprint overrides: a package name keyed by reference designator first,
   * then by symbol name. Unmatched parts use {@link packageForSymbol}.
   */
  packages?: Record<string, string>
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
/** Automatic board sizes are rounded up to this tick grid. */
const BOARD_GRID = 10

interface FootprintPlan {
  part: DesignPart
  packageName: string
  padIds: string[]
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

/** Half extent of the copper of a package, in ticks. */
function packageExtent(packageDef: PackageDef): { halfWidth: number; halfHeight: number } {
  let halfWidth = 0
  let halfHeight = 0
  for (const pad of packageDef.pads) {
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
 * order follows the symbol pin order and the package table is fixed.
 *
 * @param design the schematic to import
 * @param options placement and package overrides
 */
export function pcbFromDesign(
  design: Design,
  options: PcbFromDesignOptions = {},
): PcbFromDesignResult {
  const columns = positiveInteger(options.columns, DEFAULT_COLUMNS)
  const pitch = positiveTick(options.pitch, DEFAULT_PITCH)
  const packages = options.packages ?? {}

  const netlist = deriveNetlist(design)
  const netOfPin = new Map<string, string | null>()
  for (const pin of netlist.pins) netOfPin.set(pinKey(pin.ref, pin.pin), pin.net)

  const parts = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  const skipped: string[] = []
  const plans: FootprintPlan[] = []

  for (const part of parts) {
    const symbol = getSymbol(part.symbol)
    const override = packages[part.ref] ?? packages[part.symbol]
    const packageName = override ?? packageForSymbol(part.symbol)
    if (packageName === null) {
      skipped.push(part.ref)
      continue
    }
    const packageDef = getPackage(packageName)
    const extent = packageExtent(packageDef)
    plans.push({
      part,
      packageName,
      padIds: symbol.pins.map((pin) => pin.id),
      halfWidth: extent.halfWidth,
      halfHeight: extent.halfHeight,
    })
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
  const unconnected: string[] = []
  plans.forEach((plan, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const footprint: PcbFootprint = footprintFor(plan.packageName, plan.part.ref, {
      x: roundTick(firstX + column * pitch),
      y: roundTick(firstY + row * pitch),
    }, plan.padIds)
    for (const pad of footprint.pads) {
      const net = netOfPin.get(pinKey(plan.part.ref, pad.id)) ?? null
      if (net === null) {
        unconnected.push(`${plan.part.ref}.${pad.id}`)
      } else {
        pad.net = net
      }
    }
    pcb.footprints.push(footprint)
  })

  return { pcb, skipped, unconnected }
}
