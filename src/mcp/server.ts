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
import type { ParameterSpec, ParametersSpec } from '@deepseek-ai/dsh-tools'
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

const SUPPORTED_PROTOCOL_VERSIONS: readonly string[] = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const DEFAULT_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0]

interface JsonRpcError {
  code: number
  message: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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
  if (!isRecord(params)) {
    return {
      content: [{ type: 'text', text: 'tools/call params must be an object' }],
      isError: true,
    }
  }
  if (typeof params.name !== 'string') {
    return {
      content: [{ type: 'text', text: 'tools/call params.name must be a string' }],
      isError: true,
    }
  }
  const name = params.name
  const tool = tools.find((entry) => entry.name === name)
  if (!tool) {
    return {
      content: [{ type: 'text', text: `unknown tool ${JSON.stringify(name)}` }],
      isError: true,
    }
  }
  const args = params.arguments === undefined ? {} : params.arguments
  if (!isRecord(args)) {
    return {
      content: [{ type: 'text', text: 'tools/call arguments must be an object' }],
      isError: true,
    }
  }
  try {
    validateProperties(args, tool.parameters, 'arguments', false)
    const text = await tool.run(args, context)
    return { content: [{ type: 'text', text }] }
  } catch (error) {
    return {
      content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }],
      isError: true,
    }
  }
}

function validateProperties(
  args: Record<string, unknown>,
  properties: ParametersSpec,
  path: string,
  additionalProperties: boolean,
): void {
  for (const [key, spec] of Object.entries(properties)) {
    const value = Object.hasOwn(args, key) ? args[key] : undefined
    if (value === undefined) {
      if (spec.required === true) throw new Error(`${path}.${key} is required`)
      continue
    }
    validateValue(value, spec, `${path}.${key}`)
  }
  if (additionalProperties) return
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(properties, key)) {
      throw new Error(`${path}.${key} is not a supported parameter`)
    }
  }
}

function validateValue(value: unknown, spec: ParameterSpec, path: string): void {
  if (value === null) throw new Error(`${path} must not be null`)
  const { type, items, properties } = spec
  switch (type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${path} must be a finite number`)
      break
    case 'integer':
      if (typeof value !== 'number' || !Number.isInteger(value)) throw new Error(`${path} must be an integer`)
      break
    case 'object':
      if (!isRecord(value)) throw new Error(`${path} must be an object`)
      if (properties) validateProperties(value, properties, path, spec.additionalProperties !== false)
      break
    case 'array':
      if (!Array.isArray(value)) throw new Error(`${path} must be an array`)
      if (items) value.forEach((entry, index) => validateValue(entry, items, `${path}[${index}]`))
      break
    case 'string':
    case 'boolean':
      if (typeof value !== type) throw new Error(`${path} must be a ${type}`)
      break
  }
  if (Array.isArray(spec.enum) && !spec.enum.some((entry) => Object.is(entry, value))) {
    throw new Error(`${path} must be one of ${spec.enum.map((entry) => JSON.stringify(entry)).join(', ')}`)
  }
}

/**
 * Answer one JSON-RPC message. Returns `null` for notifications, which have no
 * response.
 */
export async function dispatch(
  message: unknown,
  tools: ToolSpec[],
  context: ToolContext,
): Promise<unknown | null> {
  const candidate = isRecord(message) ? message : undefined
  const validId =
    candidate === undefined ||
    !Object.hasOwn(candidate, 'id') ||
    candidate.id === null ||
    typeof candidate.id === 'string' ||
    (typeof candidate.id === 'number' && Number.isFinite(candidate.id))
  const validParams =
    candidate === undefined ||
    !Object.hasOwn(candidate, 'params') ||
    isRecord(candidate.params)
  const validEnvelope =
    candidate !== undefined &&
    candidate.jsonrpc === '2.0' &&
    typeof candidate.method === 'string' &&
    validId &&
    validParams
  const id = validId ? (candidate?.id ?? null) : null
  const isNotification = candidate !== undefined && !Object.hasOwn(candidate, 'id')
  const method = typeof candidate?.method === 'string' ? candidate.method : ''
  const params = candidate?.params

  const reply = (result: unknown): unknown => isNotification ? null : ({ jsonrpc: '2.0', id, result })
  const fail = (error: JsonRpcError): unknown => isNotification ? null : ({ jsonrpc: '2.0', id, error })

  if (!validEnvelope) {
    return { jsonrpc: '2.0', id, error: { code: -32600, message: 'invalid JSON-RPC request' } }
  }

  switch (method) {
    case 'initialize': {
      const requested = (params as { protocolVersion?: unknown } | undefined)?.protocolVersion
      const protocolVersion =
        typeof requested === 'string' && SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : DEFAULT_PROTOCOL_VERSION
      return reply({
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      })
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return reply({})
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply(listTools(tools))
    case 'tools/call':
      return reply(await callTool(tools, context, params))
    default:
      return fail({ code: -32601, message: `unknown method ${JSON.stringify(method)}` })
  }
}

/** Isolate parsing and execution failures to a single input line. */
export async function processMcpLine(
  line: string,
  tools: ToolSpec[],
  context: ToolContext,
): Promise<string | null> {
  if (!line.trim()) return null
  let message: unknown
  try {
    message = JSON.parse(line)
  } catch {
    return JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } })
  }
  try {
    const response = await dispatch(message, tools, context)
    return response === null ? null : JSON.stringify(response)
  } catch (error) {
    const request = message as { id?: string | number | null }
    if (request?.id === undefined) return null
    return JSON.stringify({
      jsonrpc: '2.0',
      id: request.id,
      error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
    })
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
    const response = await processMcpLine(line, tools, context)
    if (response !== null) process.stdout.write(`${response}\n`)
  }
}
