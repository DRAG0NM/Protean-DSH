/**
 * Small helpers shared across the engine.
 *
 * @module protean/engine/util
 */

const NUMERIC_PART = /(\d+)/

/**
 * Compare two reference designators the way a person reads them, so `R2` comes
 * before `R10` and `U1` before `U10`. Falls back to a plain string comparison
 * when the inputs differ in more than their trailing number.
 */
export function compareNatural(a: string, b: string): number {
  const left = a.match(NUMERIC_PART)
  const right = b.match(NUMERIC_PART)
  if (left && right) {
    const leftHead = a.slice(0, left.index)
    const rightHead = b.slice(0, right.index)
    if (leftHead === rightHead) {
      const leftTail = a.slice((left.index ?? 0) + left[1].length)
      const rightTail = b.slice((right.index ?? 0) + right[1].length)
      const delta = Number(left[1]) - Number(right[1])
      if (delta !== 0) return delta
      if (leftTail !== rightTail) return leftTail < rightTail ? -1 : 1
    }
  }
  if (a === b) return 0
  return a < b ? -1 : 1
}

/** Escape text for inclusion in XML or SVG content. */
export function escapeXml(value: unknown): string {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Render an integer tick count as a human readable length in inches. */
export function formatInches(ticks: number): string {
  return `${(ticks / 100).toFixed(2)} in`
}

/** Context attached to a {@link DesignError}. */
export interface DesignErrorContext {
  path?: string
  detail?: string
}

/**
 * A structural problem in a design file or an invalid operation. Callers catch
 * this to turn malformed input into a tool error instead of a stack trace.
 */
export class DesignError extends Error {
  readonly path?: string
  readonly detail?: string

  constructor(message: string, context: DesignErrorContext = {}) {
    super(context.path ? `${message} (at ${context.path})` : message)
    this.name = 'DesignError'
    this.path = context.path
    this.detail = context.detail
  }
}
