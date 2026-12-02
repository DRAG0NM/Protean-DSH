/**
 * Human-readable simulation report.
 *
 * The result object is the authoritative output; this module only renders it as
 * a compact table an agent can read without parsing JSON. The lines are stable:
 * they follow the deterministic order of {@link SimResult}.
 *
 * @module protean/engine/sim/report
 */

import type { SimResult } from './simulate.ts'

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/**
 * Render a simulation result as text.
 *
 * The first line states convergence and the iteration count, then every net is
 * listed with its level and drivers, and finally every diagnostic. A sheet with
 * no nets gets an explicit sentence instead of an empty table.
 */
export function formatSimulation(result: SimResult): string {
  const lines: string[] = []
  lines.push(
    result.converged
      ? `simulation converged after ${plural(result.iterations, 'iteration')}`
      : `simulation did NOT converge after ${plural(result.iterations, 'iteration')}`,
  )
  lines.push('')
  lines.push(`nets (${result.nets.length}):`)
  if (result.nets.length === 0) {
    lines.push('  no nets to simulate: the sheet has no connected pins, wires or labels')
  } else {
    for (const net of result.nets) {
      lines.push(`  ${net.name} = ${net.level}`)
      if (net.drivers.length === 0) {
        lines.push('    no drivers')
      } else {
        for (const driver of net.drivers) {
          lines.push(`    ${driver.ref}.${driver.pin} drives ${driver.level}`)
        }
      }
    }
  }
  lines.push('')
  lines.push(`diagnostics (${result.diagnostics.length}):`)
  if (result.diagnostics.length === 0) {
    lines.push('  none')
  } else {
    for (const diagnostic of result.diagnostics) {
      lines.push(`  [${diagnostic.code}] ${diagnostic.message}`)
    }
  }
  return lines.join('\n')
}
