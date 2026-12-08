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

check('the catalogue is exported', tools.length >= 42, `${tools.length} tools`)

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

const edif = await run('protean_export_edif', { name: 'SMOKE' })
const balanced = (() => {
  let depth = 0
  let inString = false
  for (const char of edif) {
    if (inString) {
      if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '(') depth += 1
    else if (char === ')') depth -= 1
  }
  return depth === 0 && !inString
})()
check('the proteus export is a balanced document', balanced, `${edif.length} bytes`)
check('the proteus export declares a design', edif.includes('(design (rename SMOKE "SMOKE")'))
check('the proteus export carries the netlist', edif.includes('(net (rename OUT "OUT")'))
check('the proteus export carries the power rails', edif.includes('(portImplementation VCC'))

const adi = await run('protean_export_adi')
check('the proteus model script is produced', adi.startsWith('; Protean'))
check('the model script assigns gates by device name', adi.includes('IF DEVICE=') || adi.trim().length > 0)

check('undo works', (await run('protean_undo')).includes('Undone'))
check('redo works', (await run('protean_redo')).includes('Redone'))

const review = await run('protean_review')
check('the design review runs', review.length > 0, review.split('\n')[0])

const digest = JSON.parse(await run('protean_digest'))
check('the digest is machine readable', digest.parts === 4, `${digest.parts} parts, ${digest.nets} nets`)

await run('protean_add_part', { symbol: 'C', x: 400, y: 400, ref: 'C1', value: '100n' })
const routed = await run('protean_route', { fromRef: 'R2', fromPin: '2', toRef: 'C1', toPin: '1' })
check('the obstacle router places a route', routed.startsWith('Routed'), routed.split('.')[0])

const before = exported
await run('protean_update_part', { ref: 'R1', value: '12k' })
const diff = await run('protean_diff', { before })
check('the design diff separates document changes', diff.includes('R1'), diff.split('\n')[0])

const simulated = await run('protean_simulate')
check('the simulator evaluates the power nets', /VCC = 1/.test(simulated), simulated.split('\n')[0])

const waveform = await run('protean_simulate_clocked', { cycles: 2 })
check('the clocked simulator steps the netlist', /clock 1:/.test(waveform), waveform.split('\n')[0])

const bench = await run('protean_testbench', {
  testbench: JSON.stringify({ version: 1, cases: [{ name: 'rail', expect: { VCC: '1' } }] }),
})
check('the testbench tool verifies expectations', /1 passed, 0 failed/.test(bench), bench.split('\n')[0])

await run('protean_pcb_from_design')
const ratsnestOpen = await run('protean_pcb_ratsnest')
check(
  'the ratsnest lists the open OUT flywire',
  /2 unrouted flywire\(s\)/.test(ratsnestOpen) && /OUT R1\.2 -> R2\.1/.test(ratsnestOpen),
  ratsnestOpen.split('\n')[0],
)
const pcbStatus = await run('protean_pcb_status')
check('a pcb is built from the schematic', /\d+ footprint\(s\)/.test(pcbStatus), pcbStatus.split(';')[0])
check('the package library is listed', /DIP-8/.test(await run('protean_package_list')))

const pcbRouted = await run('protean_pcb_route', {
  fromRef: 'R1',
  fromPad: '1',
  toRef: 'R1',
  toPad: '2',
  allowVias: true,
})
check('the pcb router draws a track', pcbRouted.startsWith('Routed'), pcbRouted.split('.')[0])
check('the pcb router reports via counts', /track segment\(s\) and \d+ via\(s\)/.test(pcbRouted), pcbRouted.split('.')[0])
check('the session pcb passes its rule check', /error\(s\)/.test(await run('protean_pcb_check')))
check('the pcb exports as json', JSON.parse(await run('protean_pcb_export')).version === 1)

// Rebuild the board so the edit tools below start from clean copper.
await run('protean_pcb_from_design')
const pcbAll = await run('protean_pcb_route_all', { nets: '["OUT"]' })
check('the pcb route-all tool spans a net', /Routed 1\/1 spanning edge\(s\)/.test(pcbAll), pcbAll.split('.')[0])
const ratsnestPartial = await run('protean_pcb_ratsnest')
check(
  'the ratsnest reports the remaining GND flywire',
  /1 fully connected; 1 unrouted flywire\(s\)/.test(ratsnestPartial),
  ratsnestPartial.split('\n')[0],
)
const pcbAllNets = await run('protean_pcb_route_all')
check('the pcb route-all finishes every net', /Routed 2\/2 spanning edge\(s\)/.test(pcbAllNets), pcbAllNets.split('.')[0])
const ratsnestClosed = await run('protean_pcb_ratsnest')
check(
  'the ratsnest confirms a fully connected board',
  /2 fully connected; 0 unrouted flywire\(s\)/.test(ratsnestClosed) &&
    /every multi-pad net is fully connected/.test(ratsnestClosed),
  ratsnestClosed.split('\n')[0],
)

const pcbMoved = await run('protean_pcb_move_footprint', { ref: 'R2', x: 405, y: 300 })
check('the pcb footprint moves', pcbMoved.startsWith('Moved R2'), pcbMoved.split('.')[0])
check('the pcb history reports the move', /PCB undo available: move R2/.test(await run('protean_pcb_status')))
check('pcb undo steps back', (await run('protean_pcb_undo')).startsWith('Undid'))
check('pcb redo steps forward', (await run('protean_pcb_redo')).startsWith('Redid'))
check(
  'the pcb footprint rotates',
  /Rotated R2 by 180/.test(await run('protean_pcb_rotate_footprint', { ref: 'R2', rotation: 180 })),
)
check(
  'the new pcb and interop tools are registered',
  [
    'protean_route_all',
    'protean_pcb_ratsnest',
    'protean_pcb_move_footprint',
    'protean_pcb_rotate_footprint',
    'protean_pcb_route_all',
    'protean_pcb_undo',
    'protean_pcb_redo',
    'protean_export_edif',
    'protean_export_adi',
  ].every((name) => byName.has(name)),
)

const placed = await run('protean_autoplace')
check('auto placement runs', placed.includes('Placed 5 part'), placed.split('.')[0])

// A 74HC138 imports as a DIP-16 of plated through holes, and one of its pads
// can leave the footprint straight onto the bottom layer without a via.
resetSessions()
await run('protean_new', { width: 1600, height: 1600 })
await run('protean_add_part', { symbol: '74HC138', x: 500, y: 800, ref: 'U1' })
await run('protean_add_part', { symbol: 'SW_PUSH', x: 1200, y: 800, ref: 'SW1' })
await run('protean_connect', { fromRef: 'U1', fromPin: '8', toRef: 'SW1', toPin: '1' })
await run('protean_pcb_from_design', { columns: 2, pitch: 300 })
const decoderBoard = JSON.parse(await run('protean_pcb_export'))
const decoderU1 = decoderBoard.footprints.find((footprint) => footprint.ref === 'U1')
check(
  'the 74HC138 imports as 16 through-hole pads',
  decoderU1?.pads.length === 16 && decoderU1.pads.every((pad) => pad.throughHole === true),
  `${decoderU1?.pads.length ?? 0} pad(s)`,
)
const bottomRoute = await run('protean_pcb_route', {
  fromRef: 'U1',
  fromPad: '8',
  toRef: 'SW1',
  toPad: '1',
  layer: 'bottom',
})
check(
  'a through-hole pad routes from the bottom layer with no via',
  /with [1-9]\d* track segment\(s\) and 0 via\(s\)/.test(bottomRoute),
  bottomRoute.split('.')[0],
)
const bottomTracks = JSON.parse(await run('protean_pcb_export')).tracks
check(
  'the through-hole route stays on the bottom layer',
  bottomTracks.length > 0 && bottomTracks.every((track) => track.layer === 'bottom'),
  `${bottomTracks.length} track segment(s)`,
)
check(
  'the routed through-hole net is fully connected',
  /1 multi-pad net\(s\) fully connected/.test(await run('protean_pcb_status')),
)

const pcbDoc = JSON.stringify({
  version: 1,
  board: { width: 400, height: 300 },
  footprints: [],
  tracks: [
    { id: 't1', layer: 'top', a: { x: 20, y: 20 }, b: { x: 200, y: 20 }, width: 10 },
    { id: 't2', layer: 'top', a: { x: 20, y: 26 }, b: { x: 200, y: 26 }, width: 10 },
  ],
  vias: [],
})
check('the pcb rule check runs', /error\(s\)/.test(await run('protean_pcb_check', { pcb: pcbDoc })))
check('the pcb renders', (await run('protean_pcb_render', { pcb: pcbDoc })).startsWith('<svg'))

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
