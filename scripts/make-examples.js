#!/usr/bin/env node
/**
 * Regenerate the checked-in examples from the engine.
 *
 * Each example is a complete "design is data" workflow: a schematic JSON, a
 * testbench JSON beside it, and one CI command that returns an exit code.
 * Generating them here keeps the checked-in bytes identical to what the engine
 * produces, so a diff in an example always means a real change.
 *
 *   examples/nand/    combinational: a NAND gate truth table
 *   examples/toggle/  clocked: a 74HC74 divide-by-two observed after N edges
 *
 * Run `npm run build` first; this script imports from `dist`.
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { parseDesign, serializeDesign, serializeTestbench } from '../dist/engine/index.js'
import { createToolSpecs } from '../dist/tools.js'

const specs = new Map(createToolSpecs().map((spec) => [spec.name, spec]))

function session(key) {
  const context = { sessionKey: key }
  return async (name, args = {}) => {
    const spec = specs.get(name)
    if (!spec) throw new Error(`no tool named ${name}`)
    return await spec.run(args, context)
  }
}

async function writeExample(name, designText, testbench) {
  await mkdir(`examples/${name}`, { recursive: true })
  const design = parseDesign(designText)
  await writeFile(`examples/${name}/design.json`, serializeDesign(design), 'utf8')
  await writeFile(`examples/${name}/testbench.json`, serializeTestbench(testbench), 'utf8')
  const edif = await session(`example-${name}`)('protean_export_edif', { name: name.toUpperCase() })
  await writeFile(`examples/${name}/design.edf`, edif, 'utf8')
  process.stdout.write(`wrote examples/${name}/{design,testbench}.json and design.edf\n`)
}

/** A 74HC00 gate with both inputs driven independently, output on net OUT. */
async function nandExample() {
  const run = session('example-nand')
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

  await writeExample('nand', await run('protean_export'), {
    version: 1,
    cases: [
      { name: 'both inputs low', states: { ST1: '0', ST2: '0' }, expect: { OUT: '1' } },
      { name: 'only first input high', states: { ST1: '1', ST2: '0' }, expect: { OUT: '1' } },
      { name: 'only second input high', states: { ST1: '0', ST2: '1' }, expect: { OUT: '1' } },
      { name: 'both inputs high', states: { ST1: '1', ST2: '1' }, expect: { OUT: '0' } },
    ],
  })
}

/** A 74HC74 with QN wired back to D: Q flips on every rising clock edge. */
async function toggleExample() {
  const run = session('example-toggle')
  await run('protean_new', { width: 1600, height: 1600 })
  await run('protean_add_part', { symbol: '74HC74', x: 700, y: 800, ref: 'U1' })
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 900, y: 200 })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 500, y: 1300 })
  await run('protean_add_part', { symbol: 'CLOCK', x: 100, y: 700, ref: 'CK1' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 100, y: 900, ref: 'PR1' })
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '14' })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U1', toPin: '7' })
  await run('protean_connect', { fromRef: 'CK1', fromPin: '1', toRef: 'U1', toPin: '3' })
  await run('protean_connect', { fromRef: 'U1', fromPin: '5', toRef: 'PR1', toPin: '1' })
  await run('protean_label', { net: 'Q', x: 100, y: 900 })
  await run('protean_wire', { x1: 500, y1: 1000, x2: 300, y2: 600 })
  await run('protean_wire', { x1: 300, y1: 600, x2: 500, y2: 600 })

  await writeExample('toggle', await run('protean_export'), {
    version: 1,
    cases: [
      { name: 'supply rails', expect: { VCC: '1', GND: '0' } },
      { name: 'after one rising edge', cycles: 1, expect: { Q: '1' } },
      { name: 'after two rising edges', cycles: 2, expect: { Q: '0' } },
      { name: 'after four rising edges', cycles: 4, expect: { Q: '0' } },
    ],
  })
}

await nandExample()
await toggleExample()
