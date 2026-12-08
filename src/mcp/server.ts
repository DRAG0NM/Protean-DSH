/**
 * Minimal Model Context Protocol server over stdio.
 *
 * The engine is the product; MCP is a second door into it, for clients that
 * speak the protocol instead of loading the Harness plugin. The surface is
 * deliberately small: `initialize`, `tools/list` and `tools/call`, which is all
 * a tool-only client needs.
 *
 * @module protean/mcp
 */

import { readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { ParametersSpec } from '@deepseek-ai/dsh-tools'
import { createToolSpecs, type ToolContext, type ToolSpec } from '../tools.ts'

function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL('../../package.json', import.meta.url), 'utf8')
    const parsed = JSON.parse(raw) as { version?: unknown }
    if (typeof parsed.version === 'string' && parsed.version.length > 0) return parsed.version
  } catch {
    // Fall back when bundled outside the package layout.
  }
  return '0.8.0'
}

export const SERVER_INFO = { name: 'protean', version: readPackageVersion() } as const

const DEFAULT_PROTOCOL_VERSION = '2024-11-05'

type JsonRpcId = string | number | null

interface JsonRpcRequest {
  jsonrpc?: unknown
  id?: JsonRpcId
  method?: unknown
  params?: unknown
}

interface JsonRpcError {
  code: number
  message: string
}

/**
 * Convert the tool parameter DSL into a JSON Schema object usable as an MCP
 * `inputSchema`.
 */
export function toInputSchema(parameters: ParametersSpec): Record<string, unknown> {
  const properties: Record<string, unknown> = {}
  const required: string[] = []
  for (const [key, spec] of Object.entries(parameters)) {
    const { required: isRequired, ...rest } = spec
    properties[key] = rest
    if (isRequired === true) required.push(key)
  }
  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: false,
  }
}

function listTools(tools: ToolSpec[]): unknown {
  return {
    tools: tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: toInputSchema(tool.parameters),
    })),
  }
}

async function callTool(
  tools: ToolSpec[],
  context: ToolContext,
  params: unknown,
): Promise<unknown> {
  const request = (params ?? {}) as { name?: unknown; arguments?: unknown }
  const name = typeof request.name === 'string' ? request.name : ''
  const tool = tools.find((entry) => entry.name === name)
  if (!tool) {
    return {
      content: [{ type: 'text', text: `unknown tool ${JSON.stringify(name)}` }],
      isError: true,
    }
  }
  const args = (request.arguments ?? {}) as Record<string, unknown>
  try {
    const text = await tool.run(args, context)
    return { content: [{ type: 'text', text }] }
  } catch (error) {
    return {
      content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
      isError: true,
    }
  }
}

/**
 * Answer one JSON-RPC message. Returns `null` for notifications, which have no
 * response.
 */
export async function dispatch(
  message: JsonRpcRequest,
  tools: ToolSpec[],
  context: ToolContext,
): Promise<unknown | null> {
  const id = message.id ?? null
  const isNotification = message.id === undefined
  const method = typeof message.method === 'string' ? message.method : ''
  const params = message.params

  const reply = (result: unknown): unknown => ({ jsonrpc: '2.0', id, result })
  const fail = (error: JsonRpcError): unknown => ({ jsonrpc: '2.0', id, error })

  if (message.jsonrpc !== '2.0') {
    return fail({ code: -32600, message: 'invalid JSON-RPC version' })
  }

  switch (method) {
    case 'initialize': {
      const requested = (params as { protocolVersion?: unknown } | undefined)?.protocolVersion
      const protocolVersion =
        typeof requested === 'string' ? requested : DEFAULT_PROTOCOL_VERSION
      return reply({
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      })
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply(listTools(tools))
    case 'tools/call':
      return reply(await callTool(tools, context, params))
    default:
      if (isNotification) return null
      return fail({ code: -32601, message: `unknown method ${JSON.stringify(method)}` })
  }
}

/**
 * Run the stdio server until stdin closes.
 *
 * One process holds one design: the MCP client is expected to keep the server
 * alive for the length of a session.
 */
export async function runMcpServer(): Promise<void> {
  const tools = createToolSpecs()
  const context: ToolContext = { sessionKey: 'mcp' }
  const reader = createInterface({ input: process.stdin, crlfDelay: Infinity })

  for await (const line of reader) {
    const trimmed = line.trim()
    if (!trimmed) continue
    let message: JsonRpcRequest
    try {
      message = JSON.parse(trimmed) as JsonRpcRequest
    } catch {
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } })}\n`,
      )
      continue
    }
    const response = await dispatch(message, tools, context)
    if (response !== null) process.stdout.write(`${JSON.stringify(response)}\n`)
  }
}
