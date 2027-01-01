/**
 * Ambient types for the Harness packages the plugin imports.
 *
 * These are declared here, rather than pulled in as a devDependency, on
 * purpose: `@deepseek-ai/dsh-tools` must resolve to the copy the running
 * Harness installed, and a second physical copy under this package's
 * `node_modules` would win Node's resolution order and split the tool
 * registry. The surface below is the part verified against DeepSeek Harness
 * 0.2.2-rc.5, 0.3.0-rc.4, and 0.4.0-rc.2; anything outside it is deliberately not described.
 */

declare module '@deepseek-ai/dsh-tools' {
  /**
   * The value schema DSL used for a tool's `output.schema`, mirrored from
   * `@deepseek-ai/dsh-tools/src/schema.ts`. It is *not* raw JSON Schema:
   * object nodes must state `additionalProperties`, and requiredness is not
   * expressible here.
   */
  export type ValueSchema =
    | {
        type: 'string' | 'number' | 'integer' | 'boolean' | 'null'
        description?: string
        enum?: readonly unknown[]
        const?: unknown
      }
    | { type: 'array'; description?: string; items?: ValueSchema }
    | {
        type: 'object'
        description?: string
        properties?: ParametersSpec
        additionalProperties: boolean
      }
    | { type: 'json'; description?: string }
    | { oneOf: readonly [ValueSchema, ValueSchema, ...ValueSchema[]] }

  /**
   * One tool parameter. `required` is only ever `true`; leaving the key out
   * means the parameter is optional.
   */
  export interface ParameterSpec {
    type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
    required?: true
    description?: string
    enum?: readonly unknown[]
    items?: ParameterSpec
    properties?: Record<string, ParameterSpec>
    additionalProperties?: boolean
  }

  /** A tool's parameter map; the root object is implicit and open. */
  export type ParametersSpec = Record<string, ParameterSpec>

  /** A block of tool output shown to the model. */
  export interface ContentBlock {
    type: 'text'
    text: string
  }

  /** The session the calling agent belongs to. */
  export interface AgentSession {
    id: string
    header?: { cwd?: string }
  }

  /** The agent that invoked the tool, when there is one. */
  export interface CallingAgent {
    session: AgentSession
  }

  /** Execution context handed to `execute`. */
  export interface ToolExec {
    /** Aborted when the user cancels the call. */
    signal: AbortSignal
    /** The invoking agent, or undefined for programmatic calls. */
    agent?: CallingAgent
  }

  export interface ToolOutput<A, R> {
    schema: ValueSchema
    render: (args: A, value: R) => ContentBlock[]
  }

  /** How `execute` relates to the execution host (introduced in DSH 0.3.0). */
  export type ToolHostMode = 'bound' | 'explicit' | 'independent'

  export interface ToolDefinition<A, R> {
    name: string
    description: string
    parameters: ParametersSpec
    output: ToolOutput<A, R>
    execute: (args: A, exec: ToolExec) => R | Promise<R>
    timeoutMs?: number
    host?: ToolHostMode
    isConcurrencySafe?: (args: A) => boolean
  }

  /** Author a tool definition. Throws on an invalid schema at load time. */
  export function defineTool<A, R>(definition: ToolDefinition<A, R>): ToolDefinition<A, R>
}

declare module '@deepseek-ai/cordis' {
  /** The plugin context handed to `apply`. Only what this plugin uses. */
  export interface Context {
    tools: {
      register: (definition: unknown) => () => void
    }
    skills?: {
      register: (registration: unknown) => () => void
    }
    on: (event: string, listener: (...args: unknown[]) => unknown) => () => void
    effect: (body: () => (() => void) | Promise<() => void>) => void
    logger?: {
      info: (...args: unknown[]) => void
      warn: (...args: unknown[]) => void
      error: (...args: unknown[]) => void
    }
  }
}
