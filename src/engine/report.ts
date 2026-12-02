/**
 * Text reports for tool output.
 *
 * These exist so an agent reads a compact, stable table instead of raw JSON for
 * the routine questions.
 *
 * @module protean/engine/report
 */

import type { Design } from './design.ts'
import { summarizeDesign } from './design.ts'
import type { Netlist } from './nets.ts'
import type { CheckResult } from './erc.ts'
import type { Bom } from './bom.ts'
import { bomToTable } from './bom.ts'

/** A one-line orientation summary of a document. */
export function formatDesign(design: Design): string {
  const summary = summarizeDesign(design)
  return `${summary.parts} part(s), ${summary.wires} wire(s), ${summary.junctions} junction(s), ${summary.labels} label(s) on a ${summary.sheet} sheet`
}

/** A net-per-line table. */
export function formatNetlist(netlist: Netlist): string {
  if (netlist.nets.length === 0) return 'No nets yet: the sheet has no connected pins.'
  const lines: string[] = []
  lines.push(`${netlist.nets.length} net(s), ${netlist.pins.length} pin(s)`)
  for (const net of netlist.nets) {
    const members = net.pins.map((pin) => `${pin.ref}.${pin.pin}(${pin.name})`).join(' ')
    const name = net.auto ? `${net.name} (auto)` : net.name
    lines.push(`${name}: ${members || '(no pins)'}`)
  }
  return lines.join('\n')
}

/** An issue-per-line report. */
export function formatCheck(result: CheckResult): string {
  const { errors, warnings, infos } = result.summary
  const head = `${errors} error(s), ${warnings} warning(s)${infos ? `, ${infos} info` : ''}`
  if (result.issues.length === 0) return `${head}\nNo findings.`
  const lines = [head]
  for (const issue of result.issues) {
    const where = issue.ref ? ` [${issue.ref}${issue.pin ? `.${issue.pin}` : ''}]` : ''
    lines.push(`${issue.severity.padEnd(7)} ${issue.rule}${where} ${issue.message}`)
  }
  return lines.join('\n')
}

/** A BOM table. */
export function formatBom(bom: Bom): string {
  if (bom.items.length === 0) return 'The sheet has no purchasable parts.'
  return `${bom.totalParts} part(s) on ${bom.totalLines} line(s)\n${bomToTable(bom)}`
}
