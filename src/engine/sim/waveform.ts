/**
 * Waveform table for a clocked simulation.
 *
 * The structured result is authoritative; this module renders it as a compact
 * table an agent can scan. One row per cycle, one `NAME=LEVEL` column per net,
 * single-character levels, and a final summary line. The rendering is stable: it
 * depends only on the result, so it can be snapshotted.
 *
 * Wide sheets are truncated to the first {@link WAVEFORM_NET_LIMIT} nets. The
 * cap keeps the table readable and the token cost bounded; the summary states
 * how many nets were left out so the truncation is never silent.
 *
 * @module protean/engine/sim/waveform
 */

import type { ClockedResult } from './clocked.ts'

/** First nets a waveform row keeps before truncating. */
export const WAVEFORM_NET_LIMIT = 12

/**
 * Render a clocked result as a stable waveform table.
 *
 * A sheet with no nets still gets its cycle rows (with no columns), so the
 * cycle count and the settled state stay visible.
 */
export function formatClocked(result: ClockedResult): string {
  const lines: string[] = []
  const nets = result.samples[0]?.nets ?? []
  const omitted = Math.max(0, nets.length - WAVEFORM_NET_LIMIT)

  for (const sample of result.samples) {
    const columns = sample.nets
      .slice(0, WAVEFORM_NET_LIMIT)
      .map((net) => `${net.name}=${net.level}`)
    lines.push(columns.length === 0 ? `clock ${sample.cycle}:` : `clock ${sample.cycle}: ${columns.join('  ')}`)
  }

  const summary = [
    `settled=${result.settled ? 'true' : 'false'}`,
    `cycles=${result.cycles}`,
    `diagnostics=${result.diagnostics.length}`,
  ]
  if (omitted > 0) {
    summary.push(`nets=${nets.length}`, `shown=${WAVEFORM_NET_LIMIT}`, `omitted=${omitted}`)
  }
  lines.push(`summary: ${summary.join(' ')}`)
  return lines.join('\n')
}
