import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createToolSpecs, resetSessions } from './tools.ts'

function harness(): (name: string, args?: Record<string, unknown>) => Promise<string> {
  const specs = new Map(createToolSpecs().map((spec) => [spec.name, spec]))
  const context = { sessionKey: 'test' }
  return async (name, args = {}) => {
    const spec = specs.get(name)
    if (!spec) throw new Error(`no tool named ${name}`)
    return await spec.run(args, context)
  }
}

test('the catalogue is complete and prefixed', () => {
  const specs = createToolSpecs()
  assert.ok(specs.length >= 33, `expected at least 33 tools, got ${specs.length}`)
  for (const spec of specs) {
    assert.match(spec.name, /^protean_[a-z_]+$/)
    assert.ok(spec.description.length > 20, `${spec.name} needs a real description`)
  }
  const names = specs.map((spec) => spec.name)
  assert.equal(new Set(names).size, names.length)
})

test('the library lists the built-in symbols', async () => {
  const run = harness()
  const text = await run('protean_library')
  assert.match(text, /NE555/)
  assert.match(text, /R\s+Resistor/)
})

test('a divider can be built, checked and reported through the tools', async () => {
  resetSessions()
  const run = harness()

  assert.match(await run('protean_new'), /empty schematic/)
  assert.match(await run('protean_add_part', { symbol: 'PWR_VCC', x: 100, y: 100 }), /#PWR1/)
  assert.match(
    await run('protean_add_part', { symbol: 'R', x: 100, y: 140, ref: 'R1', value: '10k' }),
    /R1/,
  )
  assert.match(
    await run('protean_add_part', { symbol: 'R', x: 100, y: 220, ref: 'R2', value: '22k' }),
    /R2/,
  )
  assert.match(await run('protean_add_part', { symbol: 'PWR_GND', x: 100, y: 280 }), /#PWR2/)

  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'R1', toPin: '1' })
  await run('protean_connect', { fromRef: 'R1', fromPin: '2', toRef: 'R2', toPin: '1' })
  await run('protean_connect', { fromRef: 'R2', fromPin: '2', toRef: '#PWR2', toPin: '1' })
  await run('protean_label', { net: 'OUT', x: 100, y: 160 })

  const checked = await run('protean_check')
  assert.match(checked, /^0 error\(s\), 0 warning\(s\)/)

  const netlist = await run('protean_netlist')
  assert.match(netlist, /OUT:/)
  assert.match(netlist, /R1\.2/)

  const bom = await run('protean_bom')
  assert.match(bom, /10k/)
  assert.match(bom, /22k/)

  const svg = await run('protean_render')
  assert.ok(svg.startsWith('<svg'))

  const exported = await run('protean_export')
  assert.match(exported, /"version": 1/)
})

test('undo and redo walk the history', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100 })

  assert.match(await run('protean_undo'), /Undone/)
  assert.match(await run('protean_status'), /0 part/)
  assert.match(await run('protean_redo'), /Redone/)
  assert.match(await run('protean_status'), /1 part/)
})

test('editing before opening a design explains what to do', async () => {
  resetSessions()
  const run = harness()
  await assert.rejects(() => run('protean_add_part', { symbol: 'R', x: 0, y: 0 }), /protean_new/)
})

test('a design exported and imported again keeps its parts', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'C', x: 200, y: 200, value: '100n' })
  const text = await run('protean_export')

  resetSessions()
  const imported = harness()
  assert.match(await imported('protean_import', { design: text }), /Imported/)
  assert.match(await imported('protean_status'), /1 part/)
})

test('an unknown symbol is reported by name', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await assert.rejects(
    () => run('protean_add_part', { symbol: 'NOPE', x: 0, y: 0 }),
    /unknown symbol "NOPE"/,
  )
})

test('the review reports an LED straight across the rails', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 100, y: 100 })
  await run('protean_add_part', { symbol: 'LED', x: 100, y: 160, ref: 'D1' })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 100, y: 220 })
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'D1', toPin: '1' })
  await run('protean_connect', { fromRef: 'D1', fromPin: '2', toRef: '#PWR2', toPin: '1' })

  const review = await run('protean_review')
  assert.match(review, /led-without-series-resistor/)
  assert.match(review, /D1/)
})

test('the digest is machine readable', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, value: '1k' })
  await run('protean_add_part', { symbol: 'C', x: 300, y: 100, value: '100n' })
  const digest = JSON.parse(await run('protean_digest')) as {
    parts: number
    byPrefix: Array<{ prefix: string; count: number }>
  }
  assert.equal(digest.parts, 2)
  assert.deepEqual(
    digest.byPrefix.map((entry) => entry.prefix),
    ['C', 'R'],
  )
})

test('auto placement separates parts that were stacked', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R1' })
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R2' })
  await run('protean_add_part', { symbol: 'NE555', x: 100, y: 100, ref: 'U1' })

  const placed = await run('protean_autoplace')
  assert.match(placed, /Placed 3 part/)
  assert.match(await run('protean_status'), /3 part/)
})

test('the obstacle-avoiding router draws the connection', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R1' })
  await run('protean_add_part', { symbol: 'R', x: 500, y: 100, ref: 'R2' })

  const routed = await run('protean_route', {
    fromRef: 'R1',
    fromPin: '1',
    toRef: 'R2',
    toPin: '1',
  })
  assert.match(routed, /Routed R1\.1 to R2\.1 with [1-9]\d* segment/)
  assert.match(await run('protean_netlist'), /R1\.1/)
})

test('pcb check reports copper that is too close', async () => {
  resetSessions()
  const run = harness()
  const pcb = JSON.stringify({
    version: 1,
    board: { width: 400, height: 300 },
    footprints: [],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 20, y: 20 }, b: { x: 200, y: 20 }, width: 10 },
      { id: 't2', layer: 'top', a: { x: 20, y: 26 }, b: { x: 200, y: 26 }, width: 10 },
    ],
    vias: [],
  })
  const report = await run('protean_pcb_check', { pcb })
  assert.match(report, /error\(s\)/)
  assert.match(report, /track-short|track-clearance/)
})

test('pcb render draws both layers', async () => {
  resetSessions()
  const run = harness()
  const pcb = JSON.stringify({
    version: 1,
    board: { width: 400, height: 300 },
    footprints: [],
    tracks: [
      { id: 't1', layer: 'top', a: { x: 20, y: 20 }, b: { x: 200, y: 20 }, width: 10 },
      { id: 't2', layer: 'bottom', a: { x: 20, y: 120 }, b: { x: 200, y: 120 }, width: 10 },
    ],
    vias: [],
  })
  const svg = await run('protean_pcb_render', { pcb })
  assert.ok(svg.startsWith('<svg'))
  assert.ok(svg.includes('data-layer="top"'))
  assert.ok(svg.includes('data-layer="bottom"'))
})

test('a malformed pcb document is rejected with a message', async () => {
  resetSessions()
  const run = harness()
  await assert.rejects(() => run('protean_pcb_check', { pcb: '{"version":1}' }), /invalid|must|expected/i)
})

test('the package library is listed', async () => {
  resetSessions()
  const run = harness()
  const text = await run('protean_package_list')
  assert.match(text, /DIP-8/)
  assert.match(text, /0603/)
})

test('a package override changes the footprint geometry', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R1', value: '1k' })
  await run('protean_pcb_from_design', { packages: '{"R1":"0805"}' })
  const board = JSON.parse(await run('protean_pcb_export')) as {
    footprints: Array<{ ref: string; pads: Array<{ at: { x: number }; size: { w: number } }> }>
  }
  const r1 = board.footprints.find((footprint) => footprint.ref === 'R1')
  assert.ok(r1)
  assert.equal(r1.pads[0]?.at.x, -4)
  assert.equal(r1.pads[1]?.at.x, 4)
  assert.equal(r1.pads[0]?.size.w, 4)
})

test('an unknown package names the ones that exist', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R1' })
  await assert.rejects(
    () => run('protean_pcb_from_design', { packages: '{"R1":"BGA-900"}' }),
    /unknown package/,
  )
})

test('a pcb is built from the schematic, routed and checked', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 100, y: 100 })
  await run('protean_add_part', { symbol: 'R', x: 100, y: 140, ref: 'R1', value: '10k' })
  await run('protean_add_part', { symbol: 'R', x: 100, y: 220, ref: 'R2', value: '22k' })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 100, y: 280 })
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'R1', toPin: '1' })
  await run('protean_connect', { fromRef: 'R1', fromPin: '2', toRef: 'R2', toPin: '1' })
  await run('protean_connect', { fromRef: 'R2', fromPin: '2', toRef: '#PWR2', toPin: '1' })

  const built = await run('protean_pcb_from_design')
  assert.match(built, /2 footprint/)
  assert.match(built, /skipped #PWR1, #PWR2/)

  const routed = await run('protean_pcb_route', {
    fromRef: 'R1',
    fromPad: '2',
    toRef: 'R2',
    toPad: '1',
  })
  assert.match(routed, /Routed R1\.2 to R2\.1 with [1-9]\d* track segment/)

  assert.match(await run('protean_pcb_status'), /[1-9]\d* track\(s\)/)
  assert.match(await run('protean_pcb_check'), /^0 error\(s\)/)
  assert.match(await run('protean_pcb_export'), /"version": 1/)
})

test('a pcb tool without a board explains what to do', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await assert.rejects(() => run('protean_pcb_status'), /protean_pcb_from_design/)
})

test('the diff separates a value change from a connectivity change', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'R', x: 100, y: 100, ref: 'R1', value: '1k' })
  await run('protean_add_part', { symbol: 'R', x: 100, y: 200, ref: 'R2', value: '1k' })
  await run('protean_connect', { fromRef: 'R1', fromPin: '2', toRef: 'R2', toPin: '1' })
  const before = await run('protean_export')

  await run('protean_update_part', { ref: 'R1', value: '2k' })
  const valueDiff = await run('protean_diff', { before })
  assert.match(valueDiff, /R1/)
  assert.match(valueDiff, /2k/)

  await run('protean_delete_part', { ref: 'R2' })
  const structural = await run('protean_diff', { before })
  assert.match(structural, /R2/)
})

test('the diff needs something to compare against', async () => {
  resetSessions()
  const run = harness()
  await assert.rejects(() => run('protean_diff', {}), /pass at least one design/)
})

test('the simulator evaluates a NAND gate through the tools', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new', { width: 1600, height: 1600 })
  // A DIP-14 has seven pins per side, so at y=800 its pins run from y=500 to y=1100.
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

  assert.match(await run('protean_simulate', { states: '{"ST1":"1","ST2":"1"}' }), /OUT = 0/)
  assert.match(await run('protean_simulate', { states: '{"ST1":"0","ST2":"1"}' }), /OUT = 1/)
})

test('the simulator reports two stimuli fighting over one net', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 100, y: 100, ref: 'ST1' })
  await run('protean_add_part', { symbol: 'LOGICSTATE', x: 300, y: 100, ref: 'ST2' })
  await run('protean_connect', { fromRef: 'ST1', fromPin: '1', toRef: 'ST2', toPin: '1' })
  const text = await run('protean_simulate', { states: '{"ST1":"0","ST2":"1"}' })
  assert.match(text, /\[contention\]/)
})

test('a malformed states argument is rejected', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await assert.rejects(() => run('protean_simulate', { states: 'not json' }), /JSON text/)
})

test('the testbench tool reports pass and fail per case', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 100, y: 100 })
  await run('protean_add_part', { symbol: 'R', x: 100, y: 160, ref: 'R1', value: '10k' })
  // A lone power flag is not a net of its own; it needs a second pin on it.
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'R1', toPin: '1' })

  const passing = await run('protean_testbench', {
    testbench: JSON.stringify({ version: 1, cases: [{ name: 'rail', expect: { VCC: '1' } }] }),
  })
  assert.match(passing, /1 passed, 0 failed/)

  const failing = await run('protean_testbench', {
    testbench: JSON.stringify({ version: 1, cases: [{ name: 'wrong', expect: { VCC: '0' } }] }),
  })
  assert.match(failing, /0 passed, 1 failed/)
  assert.match(failing, /expected 0, got 1/)
})

test('a malformed testbench is rejected', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new')
  await assert.rejects(
    () => run('protean_testbench', { testbench: '{"version": 2, "cases": []}' }),
    /version/,
  )
})

test('the clocked simulator records a divide-by-two waveform', async () => {
  resetSessions()
  const run = harness()
  await run('protean_new', { width: 1600, height: 1600 })
  // DIP-14 at y=800: left pins from y=500 (pin 1) to y=1100 (pin 7).
  await run('protean_add_part', { symbol: '74HC74', x: 700, y: 800, ref: 'U1' })
  await run('protean_add_part', { symbol: 'PWR_VCC', x: 900, y: 300 })
  await run('protean_add_part', { symbol: 'PWR_GND', x: 500, y: 1300 })
  await run('protean_add_part', { symbol: 'CLOCK', x: 100, y: 700, ref: 'CK1' })
  await run('protean_add_part', { symbol: 'LOGICPROBE', x: 100, y: 900, ref: 'PR1' })
  await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'U1', toPin: '14' })
  await run('protean_connect', { fromRef: '#PWR2', fromPin: '1', toRef: 'U1', toPin: '7' })
  await run('protean_connect', { fromRef: 'CK1', fromPin: '1', toRef: 'U1', toPin: '3' })
  await run('protean_connect', { fromRef: 'U1', fromPin: '5', toRef: 'PR1', toPin: '1' })
  await run('protean_label', { net: 'Q', x: 100, y: 900 })
  // QN back to D, routed around the left of the body so it touches no pin.
  await run('protean_wire', { x1: 500, y1: 1000, x2: 300, y2: 600 })
  await run('protean_wire', { x1: 300, y1: 600, x2: 500, y2: 600 })

  const wave = await run('protean_simulate_clocked', { cycles: 4 })
  assert.match(wave, /clock 1:.*Q=1/)
  assert.match(wave, /clock 2:.*Q=0/)
})
