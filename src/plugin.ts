/**
 * Harness adapter.
 *
 * This file is the only part of the package that imports the Harness. It takes
 * the Harness-free tool specs from `tools.ts` and registers them, so the engine
 * and the tool layer stay testable in plain Node.
 *
 * @module protean/plugin
 */

import { defineTool, type ToolExec } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { createToolSpecs, type ToolSpec, type ToolContext } from './tools.ts'

export const name = 'protean'

export const inject = ['tools']

/** Output shape shared by every tool: one block of text for the model. */
interface ToolResult {
  summary: string
}

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary'],
  properties: {
    summary: { type: 'string', description: 'What the call did, and the state it left behind.' },
  },
} as const

function sessionKey(exec: ToolExec): string {
  return exec.agent?.session.id ?? 'default'
}

function adapt(spec: ToolSpec) {
  return defineTool<Record<string, unknown>, ToolResult>({
    name: spec.name,
    description: spec.description,
    parameters: spec.parameters,
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: value.summary }],
    },
    async execute(args, exec) {
      const context: ToolContext = { sessionKey: sessionKey(exec), signal: exec.signal }
      return { summary: await spec.run(args, context) }
    },
    // Every call reads and writes the session's design, so runs are serialized.
    isConcurrencySafe: () => false,
  })
}

/**
 * Register the Protean tools.
 *
 * @param ctx the plugin context
 */
export async function apply(ctx: Context): Promise<void> {
  for (const spec of createToolSpecs()) {
    ctx.effect(() => {
      const dispose = ctx.tools.register(adapt(spec))
      return () => {
        dispose()
      }
    })
  }
}
