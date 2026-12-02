#!/usr/bin/env node
/**
 * Regenerate the checked-in NAND example from the engine.
 *
 * The example exists to demonstrate the "design is data" workflow end to end:
 * a schematic JSON, a testbench JSON beside it, and a CI command that returns
 * an exit code. Generating it here keeps the checked-in bytes identical to what
 * the engine produces, so a diff in the example always means a real change.
 *
 * Run `npm run build` first; this script imports from `dist`.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { parseDesign, serializeDesign, serializeTestbench } from '../dist/engine/index.js'
import { createToolSpecs } from '../dist/tools.js'

const specs = new Map(createToolSpecs().map((spec) => [spec.name, spec]))
const context = { sessionKey: 'example-nand' }

const run = async (name, args = {}) => {
  const spec = specs.get(name)
  if (!spec) throw new Error(`no tool named ${name}`)
  return await spec.run(args, context)
}

await run('protean_new', { width: 1600, height: 1600 })
await run('protean_add_part', { symbol: '74HC00', x: 700, y: 800, ref: 'U1' })
await run('protean_add_part', { symbol: 'PWR_VCC', x: 900, y: 200 })
await run('protean_add_part', { symbol: 'PWR_GND', x: 500, y: 1300 })
await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 500, ref: 'ST1' })
await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 600, ref: 'ST2' })
await run('protean_add_part', { symbol: 'LOGICPROBE', x: 100, y: 700, ref: 'PR1' })
await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '14' })
await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U1', toPin: '7' })
await run('protean_connect', { fromRef: 'ST1', fromPin: '1', toRef: 'U1', toPin: '1' })
await run('protean_connect', { fromRef: 'ST2', fromPin: '1', toRef: 'U1', toPin: '2' })
await run('protean_connect', { fromRef: 'U1', fromPin: '3', toRef: 'PR1', toPin: '1' })
await run('protean_label', { net: 'OUT', x: 100, y: 700 })

const design = parseDesign(await run('protean_export'))
const testbench = {
  version: 1,
  cases: [
    { name: 'both inputs low', states: { ST1: '0', ST2: '0' }, expect: { OUT: '1' } },
    { name: 'only first input high', states: { ST1: '1', ST2: '0' }, expect: { OUT: '1' } },
    { name: 'only second input high', states: { ST1: '0', ST2: '1' }, expect: { OUT: '1' } },
    { name: 'both inputs high', states: { ST1: '1', ST2: '1' }, expect: { OUT: '0' } },
  ],
}

await mkdir('examples/nand', { recursive: true })
await writeFile('examples/nand/design.json', serializeDesign(design), 'utf8')
await writeFile('examples/nand/testbench.json', serializeTestbench(testbench), 'utf8')

process.stdout.write('wrote examples/nand/design.json and examples/nand/testbench.json\n')
