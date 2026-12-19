import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createToolSpecs, type ToolSpec } from '../tools.ts'
import { dispatch, processMcpLine, SERVER_INFO } from './server.ts'

const tools = createToolSpecs()
const context = { sessionKey: 'mcp-test' }
const request = (method: string, params?: Record<string, unknown>) => ({
  jsonrpc: '2.0', id: 9, method, ...(params === undefined ? {} : { params }),
})

test('invalid JSON-RPC envelopes return -32600 before dispatch', async () => {
  for (const input of [
    null, [], 42, 'ping', {}, { method: 'ping' },
    { ...request('ping'), jsonrpc: '1.0' },
    { ...request('ping'), method: 2 },
    ...[[], null, false, 'object', 7].map((params) => ({ ...request('ping'), params })),
    ...[{}, [], false, Infinity, NaN].map((id) => ({ ...request('ping'), id })),
  ]) {
    const response = await dispatch(input, tools, context)
    assert.match(JSON.stringify(response), /"code":-32600/)
  }
  for (const id of [null, 0, '']) {
    assert.deepEqual(await dispatch({ ...request('ping'), id }, tools, context), {
      jsonrpc: '2.0', id, result: {},
    })
  }
})

test('initialize keeps a supported version and falls back to the newest supported version', async () => {
  const initialize = (protocolVersion?: string) => dispatch(
    request('initialize', { protocolVersion }), tools, context,
  )
  for (const protocolVersion of ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']) {
    assert.deepEqual(await initialize(protocolVersion), {
      jsonrpc: '2.0',
      id: 9,
      result: { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO },
    })
  }
  assert.deepEqual(await initialize('9999-01-01'), await initialize('2025-11-25'))
  assert.deepEqual(await initialize(), await initialize('2025-11-25'))
})

test('valid notifications stay silent, including unknown methods and tool errors', async () => {
  for (const [method, params] of [
    ['notifications/initialized', {}],
    ['ping', {}],
    ['initialize', {}],
    ['tools/list', {}],
    ['tools/call', { name: 'unknown' }],
    ['unknown', {}],
  ] as const) {
    assert.equal(await processMcpLine(JSON.stringify({ jsonrpc: '2.0', method, params }), tools, context), null)
  }
})

test('line handling isolates parse, dispatch, and serialization errors', async () => {
  const throwingTools = [{
    get name(): string { throw new Error('name read failed') },
    description: '', parameters: {}, run: () => '',
  }]
  const unserializableTools = [{
    name: 'bad', description: '', parameters: {},
    run: () => ({ toJSON() { throw new Error('serialization failed') } }) as unknown as string,
  }]
  assert.equal(await processMcpLine('  ', tools, context), null)
  for (const [line, catalogue, code, id] of [
    ['{', tools, -32700, null],
    [JSON.stringify(request('tools/list')), throwingTools, -32603, 9],
    [JSON.stringify(request('tools/call', { name: 'bad' })), unserializableTools, -32603, 9],
  ] as const) {
    const response = JSON.parse((await processMcpLine(line, catalogue, context))!)
    assert.equal(response.id, id)
    assert.equal(response.error.code, code)
    assert.deepEqual(JSON.parse((await processMcpLine(JSON.stringify(request('ping')), catalogue, context))!), {
      jsonrpc: '2.0', id: 9, result: {},
    })
  }
  assert.equal(await processMcpLine('{"jsonrpc":"2.0","method":"tools/list"}', throwingTools, context), null)
})

test('tools/call rejects missing, wrongly typed, non-finite, out-of-enum and unknown arguments', async () => {
  const base = { symbol: 'R', x: 0, y: 0 }
  for (const [args, expectedPath] of [
    [{ symbol: 'R', y: 0 }, 'arguments.x'],
    ...[null, false, '', '0', Infinity].map((x) => [{ ...base, x }, 'arguments.x'] as const),
    [{ ...base, rotation: 90.5 }, 'arguments.rotation'],
    [{ ...base, rotation: 45 }, 'arguments.rotation'],
    [{ ...base, mirror: 'z' }, 'arguments.mirror'],
    [{ ...base, extra: true }, 'arguments.extra'],
    [null, 'tools/call arguments'],
    [[], 'tools/call arguments'],
  ] as const) {
    const response = await dispatch(request('tools/call', { name: 'protean_add_part', arguments: args }), tools, context) as {
      result: { isError: boolean; content: { text: string }[] }
    }
    assert.equal(response.result.isError, true)
    assert.ok(response.result.content[0].text.includes(expectedPath), JSON.stringify(response))
  }
  const line = '{"jsonrpc":"2.0","method":"tools/call","id":"finite","params":{"name":"protean_new","arguments":{"width":1e999}}}'
  assert.match((await processMcpLine(line, tools, context))!, /arguments\.width must be a finite number/)
  const valid = await dispatch(request('tools/call', { name: 'protean_library', arguments: { symbol: 'R' } }), tools, context)
  assert.match(JSON.stringify(valid), /Symbol R \(Resistor\) pins/)
  assert.doesNotMatch(JSON.stringify(valid), /isError/)
})

test('structured parameter errors name their nested path and validation runs before the tool', async () => {
  let runs = 0
  const tool: ToolSpec = {
    name: 'test', description: '', run: () => { runs += 1; return 'ok' },
    parameters: {
      items: {
        type: 'array', required: true,
        items: {
          type: 'object', additionalProperties: false,
          properties: { enabled: { type: 'boolean', required: true } },
        },
      },
    },
  }
  const call = (items: unknown) => dispatch(request('tools/call', {
    name: tool.name, arguments: { items },
  }), [tool], context)
  assert.match(JSON.stringify(await call([{ enabled: true }, { enabled: 'false' }])), /arguments\.items\[1\]\.enabled/)
  assert.match(JSON.stringify(await call([{ enabled: true, extra: 0 }])), /arguments\.items\[0\]\.extra/)
  assert.equal(runs, 0)
  assert.match(JSON.stringify(await call([{ enabled: false }])), /"text":"ok"/)
  assert.equal(runs, 1)
})
