/**
 * Version diff for a design: the schematic equivalent of `git diff`.
 *
 * Two documents in, one plain JSON report out: parts added, removed and
 * changed, nets added, removed, renamed, split, merged or moved between pins,
 * plus wire and junction counts. Everything is deterministic and serializable,
 * so the result can go straight to a tool result or a file.
 *
 * Callers import this module from `protean/engine/diff`; `src/engine/index.ts`
 * is untouched on purpose, so adding a diff command to the tool layer stays a
 * separate change.
 *
 * @module protean/engine/diff
 */

export * from './design.ts'
export * from './summary.ts'
