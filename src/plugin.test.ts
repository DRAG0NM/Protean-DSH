import { registerHooks } from 'node:module'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { TOOL_NAMES } from './tools.ts'

/**
 * `@deepseek-ai/dsh-tools` is deliberately not installed: the running Harness
 * owns the one physical copy, and the package only ships ambient types for it.
 * The adapter still has to be testable, so this hook answers that one bare
 * specifier with an inline module whose `defineTool` is the identity function.
 * The stub lives in memory, never in `node_modules`.
 */
const stubUrl =
  'data:text/javascript,' + encodeURIComponent('export const defineTool = (definition) => definition\n')

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@deepseek-ai/dsh-tools') return { url: stubUrl, shortCircuit: true }
    return nextResolve(specifier, context)
  },
})

const { apply } = await import('./plugin.ts')

interface RegisteredTool {
  name: string
  host?: string
  isConcurrencySafe?: (args: Record<string, unknown>) => boolean
  execute: (args: Record<string, unknown>, exec: unknown) => Promise<{ summary: string }>
}

function mockContext(registered: RegisteredTool[], disposers: Array<() => void>) {
  return {
    tools: {
      register(definition: RegisteredTool) {
        registered.push(definition)
        return () => {}
      },
    },
    effect(body: () => (() => void) | Promise<() => void>) {
      const dispose = body()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
  } as never
}

test('apply registers every tool as an effect with the same names as TOOL_NAMES', async () => {
  const registered: RegisteredTool[] = []
  const disposers: Array<() => void> = []
  await apply(mockContext(registered, disposers))

  const names = registered.map((tool) => tool.name)
  assert.ok(names.length >= 42, `expected at least 42 registered tools, got ${names.length}`)
  assert.deepEqual(names, [...TOOL_NAMES])
  assert.deepEqual(new Set(names), new Set(TOOL_NAMES))
  assert.equal(disposers.length, registered.length, 'every registration returns its dispose')
})

test('a cancelled call cannot open a design in the session', async () => {
  const registered: RegisteredTool[] = []
  const disposers: Array<() => void> = []
  await apply(mockContext(registered, disposers))
  const byName = new Map(registered.map((tool) => [tool.name, tool]))
  const agent = { session: { id: 'cancelled-new' } }
  const reason = new Error('turn cancelled')
  try {
    await assert.rejects(byName.get('protean_new')!.execute({}, { agent, signal: AbortSignal.abort(reason) }), reason)
    await assert.rejects(
      byName.get('protean_status')!.execute({}, { agent, signal: new AbortController().signal }),
      /no design is open/,
    )
  } finally {
    for (const dispose of disposers) dispose()
  }
})

test('a call without signal or agent falls back safely to the default session', async () => {
  const registered: RegisteredTool[] = []
  const disposers: Array<() => void> = []
  await apply(mockContext(registered, disposers))
  const byName = new Map(registered.map((tool) => [tool.name, tool]))
  try {
    const created = await byName.get('protean_new')!.execute({}, {})
    assert.match(created.summary, /empty schematic/)
    const status = await byName.get('protean_status')!.execute({}, {})
    assert.match(status.summary, /0 part\(s\)/)
  } finally {
    for (const dispose of disposers) dispose()
  }
})

test('every registered tool is serialized and returns a summary', async () => {
  const registered: RegisteredTool[] = []
  const disposers: Array<() => void> = []
  await apply(mockContext(registered, disposers))

  for (const tool of registered) {
    assert.equal(tool.host, 'independent', `${tool.name} must declare host: independent`)
    assert.equal(tool.isConcurrencySafe?.({}), false, `${tool.name} must not be concurrency safe`)
  }

  const byName = new Map(registered.map((tool) => [tool.name, tool]))
  const exec = {
    signal: new AbortController().signal,
    agent: { session: { id: 'plugin-test', header: { cwd: process.cwd() } } },
  }
  const created = byName.get('protean_new')
  const status = byName.get('protean_status')
  assert.ok(created, 'protean_new is registered')
  assert.ok(status, 'protean_status is registered')

  const first = await created.execute({}, exec)
  assert.equal(typeof first.summary, 'string')
  assert.ok(first.summary.length > 0)

  const second = await status.execute({}, exec)
  assert.equal(typeof second.summary, 'string')
  assert.ok(second.summary.length > 0)

  for (const dispose of disposers) dispose()
})
