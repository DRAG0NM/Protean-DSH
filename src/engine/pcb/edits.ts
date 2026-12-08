/**
 * Pure footprint edits for the PCB document.
 *
 * Like the schematic edit operations every function takes a document and
 * returns a *new* one, so a caller can hold the previous board, diff it, or
 * undo by discarding the result. No operation mutates its input.
 *
 * A footprint stores its pads as offsets from the footprint origin, so moving
 * one is a single coordinate change. Rotation has no separate field: it is
 * applied to the pad offsets themselves, which keeps the document a snapshot
 * of copper rather than a stack of transforms. Because only quarter turns are
 * supported, that representation stays exact: a 90 or 270 degree turn swaps the
 * width and height of a rectangular pad, and four turns return the pads to
 * where they started.
 *
 * @module protean/engine/pcb/edits
 */

import { normalizePoint, normalizeRotation, rotatePoint, type Point, type Rotation } from '../geometry.ts'
import { DesignError } from '../util.ts'
import { clonePcb, type PcbDesign, type PcbFootprint } from './document.ts'

/** Find one footprint by reference, or fail with a {@link DesignError}. */
function findFootprint(pcb: PcbDesign, ref: string): PcbFootprint {
  const footprint = pcb.footprints.find((entry) => entry.ref === ref)
  if (!footprint) {
    throw new DesignError(`no footprint with reference ${JSON.stringify(String(ref))}`)
  }
  return footprint
}

/** Move a footprint's origin to an absolute point, leaving its pads untouched. */
export function moveFootprint(pcb: PcbDesign, ref: string, at: Point): PcbDesign {
  const next = clonePcb(pcb)
  const footprint = findFootprint(next, ref)
  footprint.at = normalizePoint(at)
  return next
}

/**
 * Rotate a footprint clockwise about its own origin by a quarter turn.
 *
 * Pin-1 landmarks follow the pads: each pad offset is rotated and a
 * rectangular pad's width and height are swapped for 90 and 270 degrees, so
 * the copper shape stays correct. A circular pad keeps its diameter.
 *
 * @throws DesignError when no footprint carries `ref`
 * @throws RangeError when `rotation` is not 0, 90, 180 or 270
 */
export function rotateFootprint(
  pcb: PcbDesign,
  ref: string,
  rotation: Rotation | number,
): PcbDesign {
  const angle = normalizeRotation(rotation)
  const swapSize = angle === 90 || angle === 270
  const next = clonePcb(pcb)
  const footprint = findFootprint(next, ref)
  footprint.pads = footprint.pads.map((pad) => {
    const at = rotatePoint(normalizePoint(pad.at), angle)
    if (!swapSize || pad.shape !== 'rect') return { ...pad, at }
    return { ...pad, at, size: { w: pad.size.h, h: pad.size.w } }
  })
  return next
}
