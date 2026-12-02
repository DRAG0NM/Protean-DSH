/**
 * Layout helpers: automatic placement and orthogonal routing.
 *
 * This submodule builds on the rest of the engine but is not part of it yet:
 * `src/engine/index.ts` deliberately stays unchanged, so importing from here is
 * the only way in until the public surface is extended on purpose.
 *
 * @module protean/engine/layout
 */

export * from './placement.ts'
export * from './routing.ts'
