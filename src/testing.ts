/**
 * Fixtures shared by the tests. Excluded from the build: nothing in `dist`
 * imports it.
 *
 * @module protean/testing
 */

import {
  addLabel,
  addPart,
  addWire,
  createDesign,
  type Design,
} from './engine/index.ts'

/** A supply-to-ground divider with a labelled mid node. */
export function dividerDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 100, y: 100 } }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 140 }, ref: 'R1', value: '10k' }).design
  design = addPart(design, { symbol: 'R', at: { x: 100, y: 220 }, ref: 'R2', value: '22k' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 100, y: 280 } }).design
  design = addWire(design, { x: 100, y: 100 }, { x: 100, y: 120 }).design
  design = addWire(design, { x: 100, y: 160 }, { x: 100, y: 200 }).design
  design = addWire(design, { x: 100, y: 240 }, { x: 100, y: 280 }).design
  design = addLabel(design, 'OUT', { x: 100, y: 160 })
  return design
}

/** Two wires that cross, with no junction at the crossing. */
export function crossingDesign(): Design {
  let design = createDesign()
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 0, y: 0 } }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 50, y: 100 } }).design
  design = addWire(design, { x: 0, y: 0 }, { x: 100, y: 0 }).design
  design = addWire(design, { x: 50, y: -100 }, { x: 50, y: 100 }).design
  return design
}
