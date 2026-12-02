#!/usr/bin/env node
/**
 * End-to-end smoke test over the built output.
 *
 * The unit tests run against `src`; this script runs against `dist`, so it
 * catches a broken build, a mis-rewritten import or a stale artefact that the
 * source tests would never see. Run `npm run build` first.
 */

import { dispatch } from '../dist/mcp/server.js'
import { createToolSpecs, resetSessions } from '../dist/tools.js'

/** @type {Array<{ label: string, ok: boolean, detail: string }>} */
const checks = []

function check(label, condition, detail = '') {
  checks.push({ label, ok: Boolean(condition), detail })
}

const tools = createToolSpecs()
const context = { sessionKey: 'smoke' }
const byName = new Map(tools.map((tool) => [tool.name, tool]))
const run = async (name, args = {}) => {
  const tool = byName.get(name)
  if (!tool) throw new Error(`missing tool ${name}`)
  return await tool.run(args, context)
}

check('the catalogue is exported', tools.length >= 15, `${tools.length} tools`)

resetSessions()
check('a new design opens', (await run('protean_new')).includes('empty schematic'))

await run('protean_add_part', { symbol: 'PWR_VCC', x: 100, y: 100 })
await run('protean_add_part', { symbol: 'R', x: 100, y: 140, ref: 'R1', value: '10k' })
await run('protean_add_part', { symbol: 'R', x: 100, y: 220, ref: 'R2', value: '22k' })
await run('protean_add_part', { symbol: 'PWR_GND', x: 100, y: 280 })
await run('protean_connect', { fromRef: '#PWR1', fromPin: '1', toRef: 'R1', toPin: '1' })
await run('protean_connect', { fromRef: 'R1', fromPin: '2', toRef: 'R2', toPin: '1' })
await run('protean_connect', { fromRef: 'R2', fromPin: '2', toRef: '#PWR2', toPin: '1' })
await run('protean_label', { net: 'OUT', x: 100, y: 160 })

const checkReport = await run('protean_check')
check('the divider passes the rules check', checkReport.startsWith('0 error(s), 0 warning(s)'), checkReport.split('\n')[0])
check('the netlist names the divider nets', /^OUT:/m.test(await run('protean_netlist')))

const bom = await run('protean_bom')
check('the bom lists both resistors', bom.includes('10k') && bom.includes('22k'))

const csv = await run('protean_bom', { format: 'csv' })
check('the bom exports as csv', csv.startsWith('Symbol,Value,Quantity,References'))

const svg = await run('protean_render')
check('the render is an svg document', svg.startsWith('<svg') && svg.trimEnd().endsWith('</svg>'))
check('the render has no missing values', !svg.includes('NaN') && !svg.includes('undefined'), `${svg.length} bytes`)

const exported = await run('protean_export')
let roundTripped = false
try {
  JSON.parse(exported)
  roundTripped = true
} catch {
  roundTripped = false
}
check('the export is valid json', roundTripped, `${exported.length} bytes`)

check('undo works', (await run('protean_undo')).includes('Undone'))
check('redo works', (await run('protean_redo')).includes('Redone'))

const listed = await dispatch({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, context)
check('mcp tools/list answers', Array.isArray(listed?.result?.tools), `${listed?.result?.tools?.length ?? 0} tools`)

const initialized = await dispatch(
  { jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
  tools,
  context,
)
check('mcp initialize answers', initialized?.result?.serverInfo?.name === 'protean')

const called = await dispatch(
  {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'protean_status', arguments: {} },
  },
  tools,
  context,
)
check('mcp tools/call answers', called?.result?.content?.[0]?.type === 'text')

const failed = await dispatch(
  { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope', arguments: {} } },
  tools,
  context,
)
check('mcp reports an unknown tool', failed?.result?.isError === true)

for (const entry of checks) {
  const mark = entry.ok ? 'ok  ' : 'FAIL'
  process.stdout.write(`${mark} ${entry.label}${entry.detail ? `  (${entry.detail})` : ''}\n`)
}

const failures = checks.filter((entry) => !entry.ok)
process.stdout.write(`\n${checks.length - failures.length}/${checks.length} checks passed\n`)
if (failures.length > 0) process.exitCode = 1
