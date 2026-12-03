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
  const run = session(`example-${name}`)
  const edif = await run('protean_export_edif', { name: name.toUpperCase() })
  await writeFile(`examples/${name}/design.edf`, edif, 'utf8')
  const adi = await run('protean_export_adi')
  await writeFile(`examples/${name}/design.adi`, adi, 'utf8')
  process.stdout.write(`wrote examples/${name}/{design,testbench}.json, design.edf and design.adi\n`)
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

/**
 * Majority example: the textbook Y = AB + AC + BC built from three two-input
 * NANDs and one three-input NAND, with Proteus simulator primitives. This is
 * the case the EDIF bridge was built for: it can be imported into Proteus and,
 * with the ADI script beside it, simulated there.
 */
async function majorityExample() {
  const run = session('example-majority')
  await run('protean_new', { width: 1600, height: 1200 })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 200, ref: 'ST1' })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 300, ref: 'ST2' })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 600, ref: 'ST3' })
  await run('protean_add_part', { symbol: 'NAND_2', x: 400, y: 200, ref: 'U1' })
  await run('protean_add_part', { symbol: 'NAND_2', x: 400, y: 500, ref: 'U2' })
  await run('protean_add_part', { symbol: 'NAND_2', x: 400, y: 800, ref: 'U3' })
  await run('protean_add_part', { symbol: 'NAND_3', x: 900, y: 500, ref: 'U4' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 1300, y: 500, ref: 'PR1' })

  // Input fan-out. A stimulus pin carries exactly one wire: Proteus loses a
  // pin that has two wires ending on it when the device is imported. Branches
  // leave from junctions on the wire interior instead, and their lanes stay
  // clear of the symbol bodies.
  await run('protean_wire', { x1: 100, y1: 200, x2: 240, y2: 200 })
  await run('protean_junction', { x: 180, y: 200 })
  await run('protean_wire', { x1: 180, y1: 200, x2: 180, y2: 190 })
  await run('protean_wire', { x1: 180, y1: 190, x2: 20, y2: 190 })
  await run('protean_wire', { x1: 20, y1: 190, x2: 20, y2: 500 })
  await run('protean_wire', { x1: 20, y1: 500, x2: 240, y2: 500 })
  // B = NAND(A, B): ST2 to U1.D1, branch to U3.D0.
  await run('protean_wire', { x1: 100, y1: 300, x2: 240, y2: 300 })
  await run('protean_junction', { x: 180, y: 300 })
  await run('protean_wire', { x1: 180, y1: 300, x2: 180, y2: 450 })
  await run('protean_wire', { x1: 180, y1: 450, x2: 30, y2: 450 })
  await run('protean_wire', { x1: 30, y1: 450, x2: 30, y2: 800 })
  await run('protean_wire', { x1: 30, y1: 800, x2: 240, y2: 800 })
  // C = NAND(A, C): ST3 to U2.D1, branch to U3.D1.
  await run('protean_wire', { x1: 100, y1: 600, x2: 240, y2: 600 })
  await run('protean_junction', { x: 180, y: 600 })
  await run('protean_wire', { x1: 180, y1: 600, x2: 180, y2: 650 })
  await run('protean_wire', { x1: 180, y1: 650, x2: 10, y2: 650 })
  await run('protean_wire', { x1: 10, y1: 650, x2: 10, y2: 900 })
  await run('protean_wire', { x1: 10, y1: 900, x2: 240, y2: 900 })  // The three products feed the final three-input NAND.
  await run('protean_wire', { x1: 560, y1: 250, x2: 740, y2: 250 })
  await run('protean_wire', { x1: 740, y1: 250, x2: 740, y2: 400 })
  await run('protean_wire', { x1: 560, y1: 550, x2: 740, y2: 550 })
  await run('protean_wire', { x1: 740, y1: 550, x2: 740, y2: 500 })
  await run('protean_wire', { x1: 560, y1: 850, x2: 740, y2: 850 })
  await run('protean_wire', { x1: 740, y1: 850, x2: 740, y2: 600 })
  await run('protean_wire', { x1: 1060, y1: 500, x2: 1300, y2: 500 })
  await run('protean_label', { net: 'Y', x: 1300, y: 500 })

  const cases = []
  for (let value = 0; value < 8; value += 1) {
    const a = value & 1 ? '1' : '0'
    const b = value & 2 ? '1' : '0'
    const c = value & 4 ? '1' : '0'
    const ones = (a === '1' ? 1 : 0) + (b === '1' ? 1 : 0) + (c === '1' ? 1 : 0)
    cases.push({
      name: `${a}${b}${c} -> ${ones >= 2 ? 1 : 0}`,
      states: { ST1: a, ST2: b, ST3: c },
      expect: { Y: ones >= 2 ? '1' : '0' },
    })
  }

  await writeExample('majority', await run('protean_export'), { version: 1, cases })
}

await nandExample()
await toggleExample()
await majorityExample()




