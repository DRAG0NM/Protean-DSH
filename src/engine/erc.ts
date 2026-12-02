/**
 * Electrical rules check.
 *
 * The rules here are deliberately about the *schematic*: things a reader of
 * the sheet would call wrong. They do not model device limits, timing or
 * signal integrity, and they never guess at intent.
 *
 * @module protean/engine/erc
 */

import type { Point } from './geometry.ts'
import { validateDesign, type Design } from './design.ts'
import { deriveNetlist, type Netlist } from './nets.ts'
import { pointKey } from './geometry.ts'
import { compareNatural } from './util.ts'

export type Severity = 'error' | 'warning' | 'info'

/** One finding. */
export interface RuleIssue {
  /** Stable rule id, usable in a suppression list later. */
  rule: string
  severity: Severity
  message: string
  at?: Point
  ref?: string
  pin?: string
  net?: string
}

export interface CheckOptions {
  /** Include `info` findings; errors and warnings are always included. */
  includeInfo?: boolean
  /** Reuse an already derived netlist instead of deriving one. */
  netlist?: Netlist
}

export interface CheckResult {
  issues: RuleIssue[]
  summary: {
    errors: number
    warnings: number
    infos: number
    parts: number
    nets: number
  }
  /** True when there is at least one error. */
  ok: boolean
}

/** The rules this check can report, for documentation and tool output. */
export const RULE_CATALOG: ReadonlyArray<{ rule: string; severity: Severity; title: string }> =
  Object.freeze([
    { rule: 'invalid-design', severity: 'error', title: 'The document is structurally invalid' },
    { rule: 'unconnected-pin', severity: 'error', title: 'A pin is not connected to anything' },
    { rule: 'pin-not-junctioned', severity: 'error', title: 'A pin sits inside a wire with no junction' },
    { rule: 'output-conflict', severity: 'error', title: 'Two outputs drive the same net' },
    { rule: 'conflicting-labels', severity: 'error', title: 'One net carries several labels' },
    { rule: 'conflicting-power', severity: 'error', title: 'One net carries several power names' },
    { rule: 'single-pin-net', severity: 'warning', title: 'A net reaches only one pin' },
    { rule: 'floating-net', severity: 'warning', title: 'A net has wires but no pins' },
    { rule: 'pin-collision', severity: 'warning', title: 'Two parts have a pin at the same point' },
    { rule: 'part-off-sheet', severity: 'warning', title: 'A part sits outside the sheet' },
    { rule: 'label-not-junctioned', severity: 'warning', title: 'A label sits inside a wire with no junction' },
    { rule: 'crossing-without-junction', severity: 'info', title: 'Wires cross without a junction' },
  ])

/**
 * Run the electrical rules check.
 *
 * @param design the document to check
 * @param options `includeInfo` and an optional pre-derived netlist
 */
export function checkDesign(design: Design, options: CheckOptions = {}): CheckResult {
  const issues: RuleIssue[] = []
  const validation = validateDesign(design)
  for (const problem of validation.problems) {
    issues.push({
      rule: 'invalid-design',
      severity: 'error',
      message: `${problem.path}: ${problem.message}`,
    })
  }
  if (!validation.ok) return finish(issues, options, design, 0)

  const netlist = options.netlist ?? deriveNetlist(design)

  // Diagnostics from the netlist describe geometry that is legal but suspect.
  const strandedPins = new Set<string>()
  for (const diagnostic of netlist.diagnostics) {
    const subject = diagnostic.ref && diagnostic.pin ? `${diagnostic.ref}\u0000${diagnostic.pin}` : ''
    if (diagnostic.code === 'pin-in-wire-without-junction' && subject) {
      strandedPins.add(subject)
      issues.push({
        rule: 'pin-not-junctioned',
        severity: 'error',
        message: diagnostic.message,
        at: diagnostic.at,
        ref: diagnostic.ref,
        pin: diagnostic.pin,
      })
      continue
    }
    if (diagnostic.code === 'label-in-wire-without-junction') {
      issues.push({
        rule: 'label-not-junctioned',
        severity: 'warning',
        message: diagnostic.message,
        at: diagnostic.at,
      })
      continue
    }
    if (diagnostic.code === 'crossing-wires-without-junction') {
      issues.push({
        rule: 'crossing-without-junction',
        severity: 'info',
        message: diagnostic.message,
        at: diagnostic.at,
      })
      continue
    }
    if (diagnostic.code === 'conflicting-labels') {
      issues.push({
        rule: 'conflicting-labels',
        severity: 'error',
        message: diagnostic.message,
        at: diagnostic.at,
      })
      continue
    }
    if (diagnostic.code === 'conflicting-power') {
      issues.push({
        rule: 'conflicting-power',
        severity: 'error',
        message: diagnostic.message,
        at: diagnostic.at,
      })
    }
  }

  for (const pin of netlist.pins) {
    if (pin.net !== null) continue
    if (strandedPins.has(`${pin.ref}\u0000${pin.pin}`)) continue
    issues.push({
      rule: 'unconnected-pin',
      severity: 'error',
      message: `${pin.ref} pin ${pin.pin} (${pin.name}) is not connected to anything`,
      at: pin.at,
      ref: pin.ref,
      pin: pin.pin,
    })
  }

  for (const net of netlist.nets) {
    if (net.pins.length === 0) {
      issues.push({
        rule: 'floating-net',
        severity: 'warning',
        message: `net ${net.name} has ${net.wires.length} wire(s) but no pins`,
        at: net.anchor,
        net: net.name,
      })
    } else if (net.pins.length === 1) {
      const only = net.pins[0] as { ref: string; pin: string }
      issues.push({
        rule: 'single-pin-net',
        severity: 'warning',
        message: `net ${net.name} reaches only ${only.ref} pin ${only.pin}`,
        at: net.anchor,
        net: net.name,
      })
    }
    const outputs = net.pins.filter((pin) => pin.kind === 'output')
    if (outputs.length > 1) {
      const list = outputs.map((pin) => `${pin.ref}.${pin.pin}`).join(', ')
      issues.push({
        rule: 'output-conflict',
        severity: 'error',
        message: `net ${net.name} is driven by several outputs: ${list}`,
        at: net.anchor,
        net: net.name,
      })
    }
  }

  // Two parts sharing a pin position is a connection by touching, which is
  // legal but easy to miss when reading the sheet.
  const byPoint = new Map<string, Array<{ ref: string; pin: string; at: Point }>>()
  for (const pin of netlist.pins) {
    const key = pointKey(pin.at)
    const list = byPoint.get(key) ?? []
    list.push({ ref: pin.ref, pin: pin.pin, at: pin.at })
    byPoint.set(key, list)
  }
  for (const list of byPoint.values()) {
    const owners = [...new Set(list.map((entry) => entry.ref))]
    if (owners.length < 2) continue
    const where = list[0]?.at as Point
    issues.push({
      rule: 'pin-collision',
      severity: 'warning',
      message: `pins of ${owners.join(' and ')} share the point ${where.x},${where.y} with no wire between them`,
      at: where,
    })
  }

  for (const part of design.parts) {
    const { x, y } = part.at
    if (x < 0 || y < 0 || x > design.sheet.width || y > design.sheet.height) {
      issues.push({
        rule: 'part-off-sheet',
        severity: 'warning',
        message: `${part.ref} sits at ${x},${y}, outside the ${design.sheet.width} by ${design.sheet.height} tick sheet`,
        at: { x, y },
        ref: part.ref,
      })
    }
  }

  return finish(issues, options, design, netlist.nets.length)
}

function finish(
  issues: RuleIssue[],
  options: CheckOptions,
  design: Design,
  netCount: number,
): CheckResult {
  const kept = options.includeInfo ? issues : issues.filter((issue) => issue.severity !== 'info')
  const rank: Record<Severity, number> = { error: 0, warning: 1, info: 2 }
  kept.sort(
    (a, b) =>
      rank[a.severity] - rank[b.severity] ||
      (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0) ||
      compareNatural(a.ref ?? '', b.ref ?? ''),
  )
  const errors = kept.filter((issue) => issue.severity === 'error').length
  const warnings = kept.filter((issue) => issue.severity === 'warning').length
  const infos = kept.filter((issue) => issue.severity === 'info').length
  return {
    issues: kept,
    summary: { errors, warnings, infos, parts: design.parts.length, nets: netCount },
    ok: errors === 0,
  }
}
