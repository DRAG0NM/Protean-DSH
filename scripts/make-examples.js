#!/usr/bin/env node
/**
 * Regenerate the checked-in examples from the engine.
 *
 * Each example is a complete "design is data" workflow: a schematic JSON, a
 * testbench JSON beside it, and one CI command that returns an exit code.
 * Generating them here keeps the checked-in bytes identical to what the engine
 * produces, so a diff in an example always means a real change.
 *
 *   examples/nand/        combinational: a NAND gate truth table
 *   examples/toggle/      clocked: a 74HC74 divide-by-two observed after N edges
 *   examples/half-adder/  combinational: 74HC86 + 74HC08 as a 1-bit half adder
 *   examples/counter/     clocked: a 74HC74 + 74HC86 2-bit binary counter
 *   examples/decoder/     combinational: a 74HC138 3-to-8 decoder with enables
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

/** Draw a list of `[x1, y1, x2, y2]` orthogonal wire segments. */
async function wires(run, segments) {
  for (const [x1, y1, x2, y2] of segments) {
    await run('protean_wire', { x1, y1, x2, y2 })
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
 * A 1-bit half adder: 74HC86 XOR drives S, 74HC08 AND drives C.
 *
 * The two gates sit one above the other so a shared input trunk can drop from
 * the upper gate's input wires to the lower gate's inputs without touching any
 * pin. Outputs leave to the left, straight into their probes.
 */
async function halfAdderExample() {
  const run = session('example-half-adder')
  await run('protean_new', { width: 1800, height: 2000 })
  await run('protean_add_part', { symbol: '74HC86', x: 800, y: 600, ref: 'U1' })
  await run('protean_add_part', { symbol: '74HC08', x: 800, y: 1500, ref: 'U2' })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 300, ref: 'ST1' })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 400, ref: 'ST2' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 100, y: 500, ref: 'PR1' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 100, y: 1400, ref: 'PR2' })
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 1500, y: 200 })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 450, y: 1850 })

  // A and B into the XOR, then a T branch down into the AND inputs.
  await run('protean_connect', { fromRef: 'ST1', fromPin: '1', toRef: 'U1', toPin: '1' })
  await run('protean_wire', { x1: 300, y1: 300, x2: 300, y2: 1200 })
  await run('protean_wire', { x1: 300, y1: 1200, x2: 600, y2: 1200 })
  await run('protean_connect', { fromRef: 'ST2', fromPin: '1', toRef: 'U1', toPin: '2' })
  await run('protean_wire', { x1: 400, y1: 400, x2: 400, y2: 1300 })
  await run('protean_wire', { x1: 400, y1: 1300, x2: 600, y2: 1300 })

  await run('protean_connect', { fromRef: 'U1', fromPin: '3', toRef: 'PR1', toPin: '1' })
  await run('protean_connect', { fromRef: 'U2', fromPin: '3', toRef: 'PR2', toPin: '1' })

  // One supply trunk feeds both packages from a single flag pair.
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '14' })
  await run('protean_wire', { x1: 1500, y1: 200, x2: 1500, y2: 1200 })
  await run('protean_wire', { x1: 1500, y1: 1200, x2: 1000, y2: 1200 })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U2', toPin: '7' })
  await run('protean_wire', { x1: 450, y1: 1850, x2: 450, y2: 900 })
  await run('protean_wire', { x1: 450, y1: 900, x2: 600, y2: 900 })

  await run('protean_label', { net: 'S', x: 100, y: 500 })
  await run('protean_label', { net: 'C', x: 100, y: 1400 })

  await writeExample('half-adder', await run('protean_export'), {
    version: 1,
    cases: [
      { name: 'both inputs low', states: { ST1: '0', ST2: '0' }, expect: { S: '0', C: '0' } },
      { name: 'only A high', states: { ST1: '1', ST2: '0' }, expect: { S: '1', C: '0' } },
      { name: 'only B high', states: { ST1: '0', ST2: '1' }, expect: { S: '1', C: '0' } },
      { name: 'both inputs high', states: { ST1: '1', ST2: '1' }, expect: { S: '0', C: '1' } },
    ],
  })
}

/**
 * A 2-bit binary counter: two 74HC74 flip-flops and a 74HC86 XOR.
 *
 * The first flip-flop toggles (QN back to D); the XOR computes Q0 ^ Q1, which
 * the second flip-flop latches on the same clock edge. Four rising edges walk
 * 01, 10, 11, 00. A single supply flag pair feeds both packages, so the board
 * has one VCC island and one GND island rather than four disconnected rails.
 */
async function counterExample() {
  const run = session('example-counter')
  await run('protean_new', { width: 1800, height: 1500 })
  await run('protean_add_part', { symbol: '74HC74', x: 1200, y: 600, ref: 'U1' })
  await run('protean_add_part', { symbol: '74HC86', x: 400, y: 600, ref: 'U2' })
  await run('protean_add_part', { symbol: 'CLOCK', x: 200, y: 100, ref: 'CK1' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 750, y: 200, ref: 'PR1' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 1600, y: 800, ref: 'PR2' })
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 700, y: 250 })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 700, y: 1400 })

  // One clock trunk over both packages: down to 1CLK, over, down to 2CLK.
  await run('protean_wire', { x1: 200, y1: 100, x2: 950, y2: 100 })
  await run('protean_wire', { x1: 950, y1: 100, x2: 950, y2: 500 })
  await run('protean_wire', { x1: 950, y1: 500, x2: 1000, y2: 500 })
  await run('protean_wire', { x1: 950, y1: 100, x2: 1450, y2: 100 })
  await run('protean_wire', { x1: 1450, y1: 100, x2: 1450, y2: 600 })
  await run('protean_wire', { x1: 1450, y1: 600, x2: 1400, y2: 600 })

  // Bit 0 toggles: QN back to D, routed left of the package.
  await run('protean_wire', { x1: 1000, y1: 800, x2: 800, y2: 800 })
  await run('protean_wire', { x1: 800, y1: 800, x2: 800, y2: 400 })
  await run('protean_wire', { x1: 800, y1: 400, x2: 1000, y2: 400 })

  // Q0 drives XOR 1B and a probe.
  await run('protean_connect', { fromRef: 'U1', fromPin: '5', toRef: 'U2', toPin: '10' })
  await run('protean_wire', { x1: 750, y1: 700, x2: 750, y2: 200 })

  // Q1 drives XOR 1A and a probe, routed under both packages.
  await run('protean_wire', { x1: 1400, y1: 800, x2: 1500, y2: 800 })
  await run('protean_wire', { x1: 1500, y1: 800, x2: 1600, y2: 800 })
  await run('protean_wire', { x1: 1500, y1: 800, x2: 1500, y2: 1050 })
  await run('protean_wire', { x1: 1500, y1: 1050, x2: 650, y2: 1050 })
  await run('protean_wire', { x1: 650, y1: 1050, x2: 650, y2: 800 })
  await run('protean_wire', { x1: 650, y1: 800, x2: 600, y2: 800 })

  // XOR result back to bit 1's D input, routed below and along the right edge.
  await run('protean_wire', { x1: 600, y1: 900, x2: 700, y2: 900 })
  await run('protean_wire', { x1: 700, y1: 900, x2: 700, y2: 1100 })
  await run('protean_wire', { x1: 700, y1: 1100, x2: 1550, y2: 1100 })
  await run('protean_wire', { x1: 1550, y1: 1100, x2: 1550, y2: 500 })
  await run('protean_wire', { x1: 1550, y1: 500, x2: 1400, y2: 500 })

  // One supply flag pair feeds both packages: VCC branches to each pin 14 and
  // GND reaches both pin 7s, so the counter has a single rail island each.
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U2', toPin: '14' })
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '14' })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U2', toPin: '7' })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U1', toPin: '7' })

  await run('protean_label', { net: 'Q0', x: 750, y: 200 })
  await run('protean_label', { net: 'Q1', x: 1600, y: 800 })

  await writeExample('counter', await run('protean_export'), {
    version: 1,
    cases: [
      { name: 'supply rails', expect: { VCC: '1', GND: '0' } },
      { name: 'after one rising edge', cycles: 1, expect: { Q0: '1', Q1: '0' } },
      { name: 'after two rising edges', cycles: 2, expect: { Q0: '0', Q1: '1' } },
      { name: 'after three rising edges', cycles: 3, expect: { Q0: '1', Q1: '1' } },
      { name: 'after four rising edges', cycles: 4, expect: { Q0: '0', Q1: '0' } },
    ],
  })
}

/**
 * A 74HC138 3-to-8 decoder: A/B/C select one active-low output and the three
 * enable pins decide whether the part decodes at all.
 *
 * The truth table walks all eight addresses. The last three cases disable the
 * part through G1, ~G2A and ~G2B respectively, when every output must be high
 * regardless of the address on A/B/C.
 */
async function decoderExample() {
  const run = session('example-decoder')
  await run('protean_new', { width: 1800, height: 1700 })
  await run('protean_add_part', { symbol: '74HC138', x: 700, y: 800, ref: 'U1' })
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 1100, y: 200 })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 300, y: 1350 })

  // Inputs sit left of the package, one horizontal wire per control pin.
  const inputs = [
    ['ST_A', '1', 450],
    ['ST_B', '2', 550],
    ['ST_C', '3', 650],
    ['ST_G2A', '4', 750],
    ['ST_G2B', '5', 850],
    ['ST_G1', '6', 950],
  ]
  for (const [ref, pin, y] of inputs) {
    await run('protean_add_part', { symbol: 'LOGICSTATE', x: 200, y, ref })
    await run('protean_connect', { fromRef: ref, fromPin: '1', toRef: 'U1', toPin: pin })
  }
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '16' })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U1', toPin: '8' })

  // One label per output pin names the net the testbench asserts.
  const outputs = [
    ['Y0', 900, 550],
    ['Y1', 900, 650],
    ['Y2', 900, 750],
    ['Y3', 900, 850],
    ['Y4', 900, 950],
    ['Y5', 900, 1050],
    ['Y6', 900, 1150],
    ['Y7', 500, 1050],
  ]
  for (const [net, x, y] of outputs) await run('protean_label', { net, x, y })

  const addressStates = (a, b, c) => ({
    ST_A: a,
    ST_B: b,
    ST_C: c,
    ST_G1: '1',
    ST_G2A: '0',
    ST_G2B: '0',
  })
  const decode = (selected) =>
    Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`Y${index}`, index === selected ? '0' : '1']))
  const allHigh = decode(-1)

  const cases = []
  for (let address = 0; address < 8; address += 1) {
    cases.push({
      name: `address ${address}`,
      states: addressStates(
        address & 1 ? '1' : '0',
        address & 2 ? '1' : '0',
        address & 4 ? '1' : '0',
      ),
      expect: decode(address),
    })
  }
  cases.push({
    name: 'disabled by G1 low',
    states: { ...addressStates('1', '0', '1'), ST_G1: '0' },
    expect: allHigh,
  })
  cases.push({
    name: 'disabled by ~G2A high',
    states: { ...addressStates('0', '1', '0'), ST_G2A: '1' },
    expect: allHigh,
  })
  cases.push({
    name: 'disabled by ~G2B high',
    states: { ...addressStates('1', '1', '1'), ST_G2B: '1' },
    expect: allHigh,
  })

  await writeExample('decoder', await run('protean_export'), { version: 1, cases })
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
await halfAdderExample()
await counterExample()
await decoderExample()
await majorityExample()
