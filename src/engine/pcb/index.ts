/**
 * Public surface of the PCB engine: document model, design rule check and
 * preview rendering. Like the schematic engine it has no Harness dependency,
 * so the same module backs tools, the MCP server and the tests.
 *
 * @module protean/engine/pcb
 */

export * from './document.ts'
export * from './drc.ts'
export * from './render.ts'
