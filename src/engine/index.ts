/**
 * Public surface of the engine. Nothing here depends on the Harness: the same
 * module backs the plugin tools, the MCP server and the tests.
 *
 * @module protean/engine
 */

export * from './util.ts'
export * from './geometry.ts'
export * from './symbols.ts'
export * from './design.ts'
export * from './nets.ts'
export * from './erc.ts'
export * from './bom.ts'
export * from './edits.ts'
export * from './journal.ts'
export * from './render.ts'
export * from './report.ts'
export * from './analysis/index.ts'
export * from './diff/index.ts'
export * from './layout/index.ts'
export * from './pcb/index.ts'
export * from './sim/index.ts'
export * from './testbench/index.ts'
export * from './interop/index.ts'
