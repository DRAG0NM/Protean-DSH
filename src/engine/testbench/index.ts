/**
 * Versionable testbenches.
 *
 * A testbench stores expected net levels as data next to the design, so the
 * same edit that changes a schematic can carry the regression it must keep
 * passing. This bundle is exported as a subpath (`protean/engine/testbench`)
 * rather than from the engine root so the schematic tools do not grow until a
 * caller opts in.
 *
 * @module protean/engine/testbench
 */

export * from './testbench.ts'
export * from './report.ts'
