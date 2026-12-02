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
  assert.ok(specs.length >= 15)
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
