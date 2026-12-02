/**
 * Human-readable testbench report.
 *
 * The result object is the authoritative output; this module only renders it as
 * stable text so a CI log or an agent can scan pass/fail without parsing JSON.
 * Lines follow the deterministic order of {@link TestbenchResult}: cases keep
 * the testbench order and expectations keep their natural net-name order.
 *
 * A failing case shows every mismatched expectation as
 * `net: expected X, got Y`, with `(missing)` when the design has no such net,
 * followed by the simulator diagnostics that explain the case.
 *
 * @module protean/engine/testbench/report
 */

import type { LogicLevel } from '../sim/index.ts'
import type { TestbenchResult } from './testbench.ts'

/** Render one level for a report line; a missing net is called out, not guessed. */
function formatLevel(level: LogicLevel | null): string {
  return level === null ? '(missing)' : level
}

/**
 * Render a testbench result as text.
 *
 * The first line is the summary. When everything passes, each case is one
 * scannable `ok <name>` line. Otherwise only the failing cases are listed, with
 * their mismatched expectations and diagnostics, so the reader can tell which
 * net and which device caused the failure. A testbench with no cases gets an
 * explicit sentence instead of an empty report.
 */
export function formatTestbench(result: TestbenchResult): string {
  const lines: string[] = []
  if (result.cases.length === 0) {
    lines.push('testbench: no cases to run (0 passed, 0 failed)')
    return lines.join('\n')
  }

  lines.push(`testbench: ${result.passed} passed, ${result.failed} failed`)
  if (result.failed === 0) {
    for (const entry of result.cases) lines.push(`ok ${entry.name}`)
    return lines.join('\n')
  }

  for (const entry of result.cases) {
    if (entry.ok) continue
    lines.push(`failed ${entry.name}`)
    for (const expectation of entry.expectations) {
      if (expectation.ok) continue
      lines.push(
        `  ${expectation.net}: expected ${expectation.expected}, got ${formatLevel(expectation.actual)}`,
      )
    }
    for (const diagnostic of entry.diagnostics) {
      lines.push(`  [${diagnostic.code}] ${diagnostic.message}`)
    }
  }
  return lines.join('\n')
}
