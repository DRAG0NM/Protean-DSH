/**
 * Human-readable rendering of a design diff.
 *
 * The tool layer can return the JSON from `diffDesigns` when a caller needs to
 * process it, but an agent or a person reading a diff wants a few lines of
 * text. `formatDesignDiff` produces exactly that: a stable, multi-line report
 * with no state beyond the diff it is handed. An empty diff becomes one clear
 * sentence instead of an empty page.
 *
 * @module protean/engine/diff/summary
 */

import type { DesignPart } from '../design.ts'
import type { DesignDiff, NetChange, PinMove } from './design.ts'

/** True when the diff reports anything at all, geometry included. */
export function hasDesignDiff(diff: DesignDiff): boolean {
  return (
    diff.parts.added.length > 0 ||
    diff.parts.removed.length > 0 ||
    diff.parts.changed.length > 0 ||
    diff.nets.added.length > 0 ||
    diff.nets.removed.length > 0 ||
    diff.nets.changed.length > 0 ||
    diff.geometry.wiresAdded > 0 ||
    diff.geometry.wiresRemoved > 0 ||
    diff.geometry.junctionsAdded > 0 ||
    diff.geometry.junctionsRemoved > 0
  )
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** One line describing a placed part, for the added and removed lists. */
function describePart(part: DesignPart): string {
  const value = part.value ? ` (${part.value})` : ''
  return `${part.ref} ${part.symbol}${value} at ${part.at.x},${part.at.y}`
}

/** `(unconnected)` reads better than an empty column for a stranded pin. */
function describeNet(name: string | null): string {
  return name ?? '(unconnected)'
}

function describePin(ref: string, pin: string): string {
  return `${ref}.${pin}`
}

function describePinLine(pin: PinMove, prefix: string): string {
  return `${prefix}${describePin(pin.ref, pin.pin)}: ${describeNet(pin.before)} -> ${describeNet(pin.after)}`
}

/** Lines for one `nets.changed` entry; structural entries detail their pins. */
function describeNetChange(change: NetChange): string[] {
  if (change.kind === 'renamed') {
    return [`  ~ renamed ${change.before[0]} -> ${change.after[0]}`]
  }
  if (change.kind === 'split') {
    return [
      `  ~ ${change.before[0]} split into ${change.after.join(', ')}`,
      ...change.pins.map((pin) => describePinLine(pin, '    ')),
    ]
  }
  if (change.kind === 'merged') {
    return [
      `  ~ ${change.before.join(', ')} merged into ${change.after[0]}`,
      ...change.pins.map((pin) => describePinLine(pin, '    ')),
    ]
  }
  return change.pins.map((pin) => describePinLine(pin, '  ~ '))
}

/**
 * Render a diff as multi-line text for tool output.
 *
 * @param diff the diff returned by `diffDesigns`
 * @returns a report, or one sentence when the documents are identical
 */
export function formatDesignDiff(diff: DesignDiff): string {
  if (!hasDesignDiff(diff)) return 'No differences: the two designs are identical.'

  const lines: string[] = ['Schematic diff']
  const { summary } = diff

  lines.push(
    `Parts: +${summary.partsAdded} -${summary.partsRemoved} ~${summary.partsChanged}`,
  )
  for (const part of diff.parts.added) lines.push(`  + ${describePart(part)}`)
  for (const part of diff.parts.removed) lines.push(`  - ${describePart(part)}`)
  for (const change of diff.parts.changed) {
    const fields = change.fields.map((field) => `${field.field} ${field.before} -> ${field.after}`)
    lines.push(`  ~ ${change.ref}: ${fields.join('; ')}`)
  }

  lines.push(`Nets: +${summary.netsAdded} -${summary.netsRemoved} ~${summary.netsChanged}`)
  for (const net of diff.nets.added) lines.push(`  + ${net.name} (${plural(net.pins, 'pin')})`)
  for (const net of diff.nets.removed) lines.push(`  - ${net.name} (${plural(net.pins, 'pin')})`)
  for (const change of diff.nets.changed) lines.push(...describeNetChange(change))

  const wires = `wires +${diff.geometry.wiresAdded} -${diff.geometry.wiresRemoved}`
  const junctions = `junctions +${diff.geometry.junctionsAdded} -${diff.geometry.junctionsRemoved}`
  lines.push(`Geometry: ${wires}, ${junctions}`)
  lines.push(`Connectivity: ${summary.connectivityChanged ? 'changed' : 'unchanged'}`)

  return lines.join('\n')
}
