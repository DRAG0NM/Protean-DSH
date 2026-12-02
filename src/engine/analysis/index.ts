/**
 * Advisory analysis over a design: review heuristics and a machine-readable
 * digest.
 *
 * Both are pure functions of the document — deterministic, non-mutating and
 * serializable — and neither duplicates a hard rule from the electrical rules
 * check. The engine root does not re-export this module: callers that want
 * advice import it from `protean/engine/analysis`.
 *
 * @module protean/engine/analysis
 */

export * from './digest.ts'
export * from './review.ts'
