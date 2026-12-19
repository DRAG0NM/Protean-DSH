/**
 * The tool layer, free of any Harness import so it can be exercised directly in
 * tests and reused by the MCP server.
 *
 * A tool spec is a name, a description written for a model, a parameter map and
 * a `run` function that returns the text the model reads. The Harness wrapper
 * in `plugin.ts` only adapts these specs to `defineTool`.
 *
 * Designs live in memory, keyed by session. Nothing is written to disk here:
 * `protean_export` hands the document back as text so the agent saves it with
 * its own filesystem tool, which keeps every write under the Harness sandbox
 * policy instead of beside it.
 *
 * @module protean/tools
 */

import type { ParametersSpec } from '@deepseek-ai/dsh-tools'
import {
  DEFAULT_SHEET,
  DesignError,
  addJunction,
  addLabel,
  addPart,
  bomToCsv,
  buildBom,
  checkDesign,
  connectPins,
  connectPoints,
  createDesign,
  createJournal,
  deletePart,
  deriveNetlist,
  describeLibrary,
  formatBom,
  formatCheck,
  formatDesign,
  formatNetlist,
  getSymbol,
  normalizeMirror,
  normalizeRotation,
  parseDesign,
  renderSvg,
  serializeDesign,
  type Design,
  type Journal,
  type Mirror,
  type Rotation,
} from './engine/index.ts'
import {
  analyzePcbConnectivity,
  autoPlace,
  checkPcb,
  diffDesigns,
  digestDesign,
  exportEdif,
  exportProteusAdi,
  formatDesignDiff,
  formatClocked,
  formatSimulation,
  formatTestbench,
  listPackages,
  moveFootprint,
  parsePcb,
  parseTestbench,
  pcbFromDesign,
  renderPcbSvg,
  reviewDesign,
  rotateFootprint,
  routeAll,
  routeAllPcb,
  routePcbConnection,
  runTestbench,
  serializePcb,
  simulate,
  simulateClocked,
  type Connection,
  type PcbDesign,
  type PcbIssue,
} from './engine/index.ts'

/** What a tool run needs from the caller. */
export interface ToolContext {
  /** Identifies the design this call belongs to. */
  sessionKey: string
  signal?: AbortSignal
}

/** One tool, independent of the Harness. */
export interface ToolSpec {
  name: string
  description: string
  parameters: ParametersSpec
  run: (args: Record<string, unknown>, context: ToolContext) => string | Promise<string>
}

interface SessionState {
  journal: Journal
  /** Label of the design as the user last saw it. */
  title: string
  /** The PCB built from this design, with its own undo history. */
  pcbJournal: Journal<PcbDesign> | null
}

const sessions = new Map<string, SessionState>()

/** Drop every in-memory design; used by tests. */
export function resetSessions(): void {
  sessions.clear()
}

function requireState(context: ToolContext): SessionState {
  const state = sessions.get(context.sessionKey)
  if (!state) {
    throw new Error('no design is open in this session; call protean_new or protean_import first')
  }
  return state
}

function requirePcbJournal(context: ToolContext): Journal<PcbDesign> {
  const state = requireState(context)
  if (state.pcbJournal === null) {
    throw new Error('no PCB is open in this session; call protean_pcb_from_design first')
  }
  return state.pcbJournal
}

function requirePcb(context: ToolContext): PcbDesign {
  return requirePcbJournal(context).current()
}

function putState(context: ToolContext, state: SessionState): void {
  sessions.set(context.sessionKey, state)
}

function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key]
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`the ${key} argument must be a non-empty string`)
  }
  return value
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`the ${key} argument must be a string`)
  return value
}

function requireNumber(args: Record<string, unknown>, key: string): number {
  const value = args[key]
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`the ${key} argument must be a number`)
  }
  return value
}

function optionalNumber(args: Record<string, unknown>, key: string): number | undefined {
  const value = args[key]
  if (value === undefined) return undefined
  return requireNumber(args, key)
}

function optionalPositiveTicks(args: Record<string, unknown>, key: string, path: string): number | undefined {
  const value = optionalNumber(args, key)
  if (value === undefined) return undefined
  const ticks = Math.round(value)
  if (ticks <= 0) throw new DesignError(`${path} must be a positive number of ticks after rounding`)
  return ticks
}

function optionalBoolean(args: Record<string, unknown>, key: string): boolean | undefined {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw new Error(`the ${key} argument must be true or false`)
  return value
}

function pointFrom(args: Record<string, unknown>): { x: number; y: number } {
  return { x: requireNumber(args, 'x'), y: requireNumber(args, 'y') }
}

function describeHistory(state: SessionState): string {
  const journal = state.journal
  const undo = journal.canUndo() ? `undo available: ${journal.nextUndoLabel()}` : 'nothing to undo'
  const redo = journal.canRedo() ? 'redo available' : 'nothing to redo'
  return `${undo}; ${redo}`
}

function describePcbHistory(journal: Journal<PcbDesign>): string {
  const undo = journal.canUndo() ? `undo available: ${journal.nextUndoLabel()}` : 'nothing to undo'
  const redo = journal.canRedo() ? 'redo available' : 'nothing to redo'
  return `PCB ${undo}; ${redo}`
}

/** One line of PCB counts, shared by the status and edit tools. */
function describePcb(pcb: PcbDesign): string {
  const pads = pcb.footprints.reduce((sum, footprint) => sum + footprint.pads.length, 0)
  return `${pcb.footprints.length} footprint(s), ${pads} pad(s), ${pcb.tracks.length} track(s), ${pcb.vias.length} via(s)`
}

function statusLine(state: SessionState): string {
  return `${formatDesign(state.journal.current())}. ${describeHistory(state)}.`
}

/** Where a PCB finding points, in the form a reader scans for. */
function pcbLocation(issue: PcbIssue): string {
  if (issue.ref) return issue.pad ? ` [${issue.ref}.${issue.pad}]` : ` [${issue.ref}]`
  if (issue.track) return ` [${issue.track}]`
  return ''
}

/** Parse the `packages` argument: a JSON object of ref-or-symbol to package name. */
function parsePackagesArgument(args: Record<string, unknown>): Record<string, string> | undefined {
  const text = optionalString(args, 'packages')
  if (text === undefined) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('the packages argument must be JSON text such as {"R1": "0805"}')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('the packages argument must be a JSON object mapping a reference or symbol to a package name')
  }
  const packages: Record<string, string> = {}
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof value !== 'string' || value.length === 0) {
      throw new Error(`the package for ${key} must be a non-empty string`)
    }
    packages[key] = value
  }
  return packages
}

/** Parse the `nets` argument: a JSON array of net names to route. */
function parseNetsArgument(args: Record<string, unknown>): string[] | undefined {
  const text = optionalString(args, 'nets')
  if (text === undefined) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('the nets argument must be JSON text such as ["GND", "VCC"]')
  }
  if (!Array.isArray(parsed)) {
    throw new Error('the nets argument must be a JSON array of net names')
  }
  const nets: string[] = []
  for (const entry of parsed) {
    if (typeof entry !== 'string' || entry.length === 0) {
      throw new Error('every entry in the nets argument must be a non-empty net name')
    }
    nets.push(entry)
  }
  return nets
}

/** Parse the `states` argument shared by the simulation tools. */
function parseStatesArgument(args: Record<string, unknown>): Record<string, '0' | '1'> | undefined {
  const text = optionalString(args, 'states')
  if (text === undefined) return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('the states argument must be JSON text such as {"ST1": "1"}')
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      'the states argument must be a JSON object mapping a reference designator to 0 or 1',
    )
  }
  const states: Record<string, '0' | '1'> = {}
  for (const [ref, value] of Object.entries(parsed as Record<string, unknown>)) {
    const level = value === '1' || value === 1 ? '1' : value === '0' || value === 0 ? '0' : undefined
    if (level === undefined) throw new Error(`the state for ${ref} must be 0 or 1`)
    states[ref] = level
  }
  return states
}

/** Parse the `connections` argument for batch schematic routing. */
function parseConnectionsArgument(args: Record<string, unknown>): Connection[] {
  const text = requireString(args, 'connections')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(
      'the connections argument must be JSON text such as [{"from":{"ref":"R1","pin":"2"},"to":{"ref":"R2","pin":"1"}}]',
    )
  }
  if (!Array.isArray(parsed)) {
    throw new Error('the connections argument must be a JSON array of {from, to} objects')
  }
  const readPinRef = (raw: unknown, label: string): { ref: string; pin: string } => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`${label} must be an object with ref and pin`)
    }
    const obj = raw as Record<string, unknown>
    if (typeof obj.ref !== 'string' || obj.ref.length === 0) {
      throw new Error(`${label}.ref must be a non-empty string`)
    }
    const pin = typeof obj.pin === 'number' ? String(obj.pin) : obj.pin
    if (typeof pin !== 'string' || pin.length === 0) {
      throw new Error(`${label}.pin must be a non-empty string or number`)
    }
    return { ref: obj.ref, pin }
  }
  return parsed.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`connections[${index}] must be an object with from and to`)
    }
    const item = entry as Record<string, unknown>
    return {
      from: readPinRef(item.from, `connections[${index}].from`),
      to: readPinRef(item.to, `connections[${index}].to`),
    }
  })
}

/** Build the tool catalogue. */
export function createToolSpecs(): ToolSpec[] {
  return [
    {
      name: 'protean_library',
      description:
        'List available schematic symbols and their pin counts, or give a symbol name to see its pin details and local coordinates.',
      parameters: {
        symbol: { type: 'string', description: 'Optional symbol name for pin details.' },
      },
      run(args) {
        const symbolName = optionalString(args, 'symbol')
        if (symbolName !== undefined) {
          const symbol = getSymbol(symbolName)
          const pins = symbol.pins
            .map((pin) => `${pin.id} ${pin.name} ${pin.kind} ${pin.at.x},${pin.at.y}`)
            .join('\n')
          return `Symbol ${symbol.name} (${symbol.title}) pins:\n${pins}`
        }
        const rows = describeLibrary().map(
          (entry) => `${entry.name.padEnd(9)} ${entry.title.padEnd(24)} ${entry.pins} pin(s)`,
        )
        return ['Library symbols:', ...rows].join('\n')
      },
    },
    {
      name: 'protean_package_list',
      description:
        'List the footprints in the PCB package library with their pad counts, so a board can be built with a specific package for a part.',
      parameters: {},
      run() {
        const rows = listPackages().map(
          (entry) => `${entry.name.padEnd(8)} ${entry.title.padEnd(26)} ${entry.pads} pad(s)`,
        )
        return ['Package library:', ...rows].join('\n')
      },
    },
    {
      name: 'protean_new',
      description:
        'Start a new empty schematic in this session, replacing any design already open. Coordinates are 0.01 inch ticks on a sheet that defaults to 1100 by 850.',
      parameters: {
        width: { type: 'number', description: `Sheet width in ticks. Default ${DEFAULT_SHEET.width}.` },
        height: { type: 'number', description: `Sheet height in ticks. Default ${DEFAULT_SHEET.height}.` },
      },
      run(args, context) {
        const width = optionalNumber(args, 'width')
        const height = optionalNumber(args, 'height')
        const design = createDesign({
          sheet: {
            ...(width === undefined ? {} : { width }),
            ...(height === undefined ? {} : { height }),
          },
        })
        const state: SessionState = { journal: createJournal(design), title: 'untitled', pcbJournal: null }
        putState(context, state)
        return `Started an empty schematic. ${statusLine(state)}`
      },
    },
    {
      name: 'protean_status',
      description:
        'Report what is on the open schematic and whether undo or redo is available.',
      parameters: {},
      run(_args, context) {
        return statusLine(requireState(context))
      },
    },
    {
      name: 'protean_add_part',
      description:
        'Place a part on the schematic. Returns the reference designator it was given. Pin names of the placed symbol can be read with protean_library or the netlist.',
      parameters: {
        symbol: { type: 'string', required: true, description: 'Library symbol name, for example R, C, NE555.' },
        x: { type: 'number', required: true, description: 'Part origin x in ticks.' },
        y: { type: 'number', required: true, description: 'Part origin y in ticks.' },
        ref: { type: 'string', description: 'Force a reference designator instead of the next free one.' },
        value: { type: 'string', description: 'Value printed on the sheet, for example 10k.' },
        rotation: { type: 'integer', enum: [0, 90, 180, 270], description: 'Rotation in degrees clockwise.' },
        mirror: { type: 'string', enum: ['none', 'x', 'y'], description: 'Mirror the symbol in its own frame.' },
      },
      run(args, context) {
        const state = requireState(context)
        const symbol = requireString(args, 'symbol')
        const at = pointFrom(args)
        const spec = {
          symbol,
          at,
          ...(optionalString(args, 'ref') === undefined ? {} : { ref: optionalString(args, 'ref') as string }),
          ...(optionalString(args, 'value') === undefined ? {} : { value: optionalString(args, 'value') as string }),
          ...(optionalNumber(args, 'rotation') === undefined
            ? {}
            : { rotation: normalizeRotation(optionalNumber(args, 'rotation')) }),
          ...(optionalString(args, 'mirror') === undefined
            ? {}
            : { mirror: normalizeMirror(optionalString(args, 'mirror')) as Mirror }),
        }
        let placed = ''
        const design = state.journal.apply(`add ${symbol}`, (current) => {
          const result = addPart(current, spec)
          placed = result.ref
          return result.design
        })
        const pins = design.parts.find((part) => part.ref === placed)
        return `Placed ${placed} (${pins ? pins.symbol : symbol}) at ${at.x},${at.y}. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_update_part',
      description:
        'Change a placed part: move it, rotate it by whole quarter turns, mirror it, or set the value printed on the sheet. Only the fields you pass change.',
      parameters: {
        ref: { type: 'string', required: true, description: 'Reference designator of the part to change.' },
        x: { type: 'number', description: 'New origin x in ticks.' },
        y: { type: 'number', description: 'New origin y in ticks.' },
        rotation: { type: 'integer', enum: [0, 90, 180, 270], description: 'Set the absolute rotation.' },
        rotateBy: { type: 'integer', enum: [90, 180, 270], description: 'Turn clockwise by this many degrees.' },
        mirror: { type: 'string', enum: ['none', 'x', 'y'], description: 'Set the mirror mode.' },
        value: { type: 'string', description: 'Set the value printed on the sheet.' },
      },
      run(args, context) {
        const state = requireState(context)
        const ref = requireString(args, 'ref')
        const rotation = optionalNumber(args, 'rotation')
        const rotateBy = optionalNumber(args, 'rotateBy')
        const mirror = optionalString(args, 'mirror')
        const value = optionalString(args, 'value')
        const x = optionalNumber(args, 'x')
        const y = optionalNumber(args, 'y')
        const current = state.journal.current()
        const index = current.parts.findIndex((part) => part.ref === ref)
        if (index === -1) throw new DesignError(`no part ${JSON.stringify(ref)} on the sheet`)
        const existing = current.parts[index]
        const nextX = x === undefined ? existing.at.x : Math.round(x)
        const nextY = y === undefined ? existing.at.y : Math.round(y)
        const nextRotation = ((rotation === undefined ? existing.rotation : normalizeRotation(rotation)) +
          (rotateBy === undefined ? 0 : normalizeRotation(rotateBy))) % 360 as Rotation
        const nextMirror = mirror === undefined ? existing.mirror : normalizeMirror(mirror)
        const nextValue = value ?? existing.value
        const changed = nextX !== existing.at.x || nextY !== existing.at.y ||
          nextRotation !== existing.rotation || nextMirror !== existing.mirror || nextValue !== existing.value
        const design = changed ? state.journal.apply(`update ${ref}`, (next) => {
          next.parts[index] = {
            ...existing, at: { x: nextX, y: nextY }, rotation: nextRotation, mirror: nextMirror, value: nextValue,
          }
          return next
        }) : current
        return `Updated ${ref}. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_delete_part',
      description:
        'Remove a part and the wires that ended on its pins.',
      parameters: {
        ref: { type: 'string', required: true, description: 'Reference designator of the part to remove.' },
      },
      run(args, context) {
        const state = requireState(context)
        const ref = requireString(args, 'ref')
        const design = state.journal.apply(`delete ${ref}`, (current) => deletePart(current, ref))
        return `Removed ${ref}. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_connect',
      description:
        'Connect two pins with orthogonal wires, adding junctions where a wire would otherwise cross an existing one. Connecting pins that already share a net changes nothing.',
      parameters: {
        fromRef: { type: 'string', required: true, description: 'Reference designator of the first part.' },
        fromPin: { type: 'string', required: true, description: 'Pin designator on the first part, for example 3.' },
        toRef: { type: 'string', required: true, description: 'Reference designator of the second part.' },
        toPin: { type: 'string', required: true, description: 'Pin designator on the second part.' },
      },
      run(args, context) {
        const state = requireState(context)
        const fromRef = requireString(args, 'fromRef')
        const fromPin = requireString(args, 'fromPin')
        const toRef = requireString(args, 'toRef')
        const toPin = requireString(args, 'toPin')
        const result = connectPins(
          state.journal.current(),
          { ref: fromRef, pin: fromPin },
          { ref: toRef, pin: toPin },
        )
        if (result.alreadyConnected) {
          return `${fromRef}.${fromPin} and ${toRef}.${toPin} already share a net; nothing changed.`
        }
        const design = state.journal.apply(`connect ${fromRef}.${fromPin} to ${toRef}.${toPin}`, () => result.design)
        return `Connected ${fromRef}.${fromPin} to ${toRef}.${toPin} with ${result.wires.length} wire(s). ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_wire',
      description:
        'Draw wires between two points, orthogonal to each other. Use it for buses, stubs and geometry that is not a pin-to-pin connection.',
      parameters: {
        x1: { type: 'number', required: true, description: 'Start x in ticks.' },
        y1: { type: 'number', required: true, description: 'Start y in ticks.' },
        x2: { type: 'number', required: true, description: 'End x in ticks.' },
        y2: { type: 'number', required: true, description: 'End y in ticks.' },
      },
      run(args, context) {
        const state = requireState(context)
        const from = { x: requireNumber(args, 'x1'), y: requireNumber(args, 'y1') }
        const to = { x: requireNumber(args, 'x2'), y: requireNumber(args, 'y2') }
        let wires = 0
        let junctions = 0
        const design = state.journal.apply('draw wire', (current) => {
          const result = connectPoints(current, from, to)
          wires = result.wires.length
          junctions = result.junctions.length
          return result.design
        })
        return `Drew ${wires} wire(s) and ${junctions} junction(s). ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_junction',
      description:
        'Add a junction dot so crossing or overlapping wires join at a point.',
      parameters: {
        x: { type: 'number', required: true, description: 'Junction x in ticks.' },
        y: { type: 'number', required: true, description: 'Junction y in ticks.' },
      },
      run(args, context) {
        const state = requireState(context)
        const at = pointFrom(args)
        const design = state.journal.apply(`junction ${at.x},${at.y}`, (current) => addJunction(current, at))
        return `Added a junction at ${at.x},${at.y}. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_label',
      description:
        'Name a net by attaching a label to a point on it. A labelled net keeps that name in the netlist and in reports.',
      parameters: {
        net: { type: 'string', required: true, description: 'Net name, for example OUT or VCC.' },
        x: { type: 'number', required: true, description: 'Label x in ticks.' },
        y: { type: 'number', required: true, description: 'Label y in ticks.' },
      },
      run(args, context) {
        const state = requireState(context)
        const net = requireString(args, 'net')
        const at = pointFrom(args)
        const design = state.journal.apply(`label ${net}`, (current) => addLabel(current, net, at))
        return `Labelled the net at ${at.x},${at.y} as ${net}. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_netlist',
      description:
        'Derive the nets from the current schematic geometry and list the pins on each one.',
      parameters: {},
      run(_args, context) {
        const state = requireState(context)
        return formatNetlist(deriveNetlist(state.journal.current()))
      },
    },
    {
      name: 'protean_check',
      description:
        'Run the electrical rules check: unconnected pins, outputs shorted together, single-pin nets and similar. Returns one finding per line.',
      parameters: {
        includeInfo: { type: 'boolean', description: 'Also report crossings that carry no junction.' },
      },
      run(args, context) {
        const state = requireState(context)
        const result = checkDesign(state.journal.current(), {
          includeInfo: optionalBoolean(args, 'includeInfo') ?? false,
        })
        return formatCheck(result)
      },
    },
    {
      name: 'protean_bom',
      description:
        'Group the parts on the sheet into a bill of materials, as a table or as CSV.',
      parameters: {
        format: { type: 'string', enum: ['table', 'csv'], description: 'Output format; table by default.' },
      },
      run(args, context) {
        const state = requireState(context)
        const format = optionalString(args, 'format') ?? 'table'
        const bom = buildBom(state.journal.current())
        return format === 'csv' ? bomToCsv(bom) : formatBom(bom)
      },
    },
    {
      name: 'protean_review',
      description:
        'Review the schematic the way an engineer would: a supply pin without a nearby decoupling capacitor, an LED without a series resistor, a floating input, unused IC pins, unlabelled nets and parts without a value. Advisory only; the hard rules are in protean_check.',
      parameters: {
        includeInfo: { type: 'boolean', description: 'Include the informational findings; warnings are always included.' },
        decouplingRadius: { type: 'number', description: 'How far, in ticks, a decoupling capacitor may sit from the supply pin. Default 300.' },
      },
      run(args, context) {
        const state = requireState(context)
        const includeInfo = optionalBoolean(args, 'includeInfo')
        const decouplingRadius = optionalNumber(args, 'decouplingRadius')
        const review = reviewDesign(state.journal.current(), {
          ...(includeInfo === undefined ? {} : { includeInfo }),
          ...(decouplingRadius === undefined ? {} : { decouplingRadius }),
        })
        if (review.findings.length === 0) {
          return `No review findings. ${review.summary.parts} part(s), ${review.summary.nets} net(s).`
        }
        const lines = [`${review.summary.warnings} warning(s), ${review.summary.infos} info`]
        for (const finding of review.findings) {
          const refs = finding.refs.length > 0 ? ` [${finding.refs.join(', ')}]` : ''
          lines.push(`${finding.severity.padEnd(7)} ${finding.rule}${refs} ${finding.message}`)
        }
        return lines.join('\n')
      },
    },
    {
      name: 'protean_digest',
      description:
        'Summarise the schematic as machine-readable JSON: parts per reference prefix, net count, the widest nets, the power nets and how many pins are isolated.',
      parameters: {
        majorNetLimit: { type: 'number', description: 'How many of the widest nets to list. Default 10.' },
      },
      run(args, context) {
        const state = requireState(context)
        const majorNetLimit = optionalNumber(args, 'majorNetLimit')
        const digest = digestDesign(state.journal.current(), {
          ...(majorNetLimit === undefined ? {} : { majorNetLimit }),
        })
        return JSON.stringify(digest, null, 2)
      },
    },
    {
      name: 'protean_simulate',
      description:
        'Evaluate the schematic as a combinational logic network and report the level of every net as 0, 1, X (undetermined) or Z (nothing drives it). Stimuli are LOGICSTATE parts; an unmodelled part is reported rather than guessed at.',
      parameters: {
        states: {
          type: 'string',
          description:
            'Stimulus overrides as JSON text, for example {"ST1": "1", "ST2": "0"}. Omitted states keep each LOGICSTATE part\'s logic property.',
        },
        maxIterations: { type: 'number', description: 'Iteration limit; 100 by default.' },
      },
      run(args, context) {
        const state = requireState(context)
        const states = parseStatesArgument(args)
        const maxIterations = optionalNumber(args, 'maxIterations')
        const result = simulate(state.journal.current(), {
          ...(states === undefined ? {} : { states }),
          ...(maxIterations === undefined ? {} : { maxIterations }),
        })
        return formatSimulation(result)
      },
    },
    {
      name: 'protean_simulate_clocked',
      description:
        'Step the schematic through clock cycles and record a waveform: one row per clock period, one column per net. Use it for a circuit whose behaviour is edge-triggered, such as a flip-flop or a counter; protean_simulate answers a single combinational state instead.',
      parameters: {
        cycles: { type: 'number', description: 'How many clock cycles to record. Default 8, at most 1000.' },
        states: {
          type: 'string',
          description:
            'Stimulus overrides as JSON text, for example {"ST1": "1"}. A CLOCK part cannot be overridden; drive CLR or PRE to preset a flip-flop.',
        },
        settleIterations: { type: 'number', description: 'Combination settling limit per phase. Default 100.' },
      },
      run(args, context) {
        const state = requireState(context)
        const cycles = optionalNumber(args, 'cycles')
        const settleIterations = optionalNumber(args, 'settleIterations')
        const states = parseStatesArgument(args)
        const result = simulateClocked(state.journal.current(), {
          ...(cycles === undefined ? {} : { cycles }),
          ...(settleIterations === undefined ? {} : { settleIterations }),
          ...(states === undefined ? {} : { states }),
        })
        return formatClocked(result)
      },
    },
    {
      name: 'protean_testbench',
      description:
        'Run a testbench against the open schematic: each case sets stimuli and expects net levels, and the reply is pass or fail per case. Keep the testbench next to the design so a change can be verified again in CI.',
      parameters: {
        testbench: {
          type: 'string',
          required: true,
          description: 'The testbench as JSON text: {"version": 1, "cases": [{"name": "...", "states": {...}, "expect": {"NET": "0"}}]}.',
        },
        strict: {
          type: 'boolean',
          description: 'Fail a case when the simulation reports any diagnostic. Off by default.',
        },
      },
      run(args, context) {
        const state = requireState(context)
        const testbench = parseTestbench(requireString(args, 'testbench'))
        const strict = optionalBoolean(args, 'strict')
        const result = runTestbench(
          state.journal.current(),
          testbench,
          strict === undefined ? {} : { strict },
        )
        return formatTestbench(result)
      },
    },
    {
      name: 'protean_autoplace',
      description:
        'Lay the parts out on a regular grid so that no two symbol bodies overlap and everything stays on the sheet. Existing wiring is dropped by default, because it was routed to the old pin positions and would mean a different connection after the move.',
      parameters: {
        grid: { type: 'number', description: 'Grid pitch that part origins snap to, in ticks. Default 10.' },
        spacing: { type: 'number', description: 'Clear space between neighbouring bodies, in ticks. Default 100.' },
        margin: { type: 'number', description: 'Space kept to the sheet border, in ticks.' },
        keepWiring: { type: 'boolean', description: 'Keep existing wires, junctions and labels instead of dropping them.' },
      },
      run(args, context) {
        const state = requireState(context)
        const grid = optionalNumber(args, 'grid')
        const spacing = optionalNumber(args, 'spacing')
        const margin = optionalNumber(args, 'margin')
        const keepWiring = optionalBoolean(args, 'keepWiring')
        const design = state.journal.apply('auto place', (current) =>
          autoPlace(current, {
            ...(grid === undefined ? {} : { grid }),
            ...(spacing === undefined ? {} : { spacing }),
            ...(margin === undefined ? {} : { margin }),
            ...(keepWiring === undefined ? {} : { keepWiring }),
          }),
        )
        return `Placed ${design.parts.length} part(s) on the grid. ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_route',
      description:
        'Route one pin-to-pin connection with an obstacle-avoiding orthogonal router that goes around symbol bodies, instead of the plain corner protean_connect draws.',
      parameters: {
        fromRef: { type: 'string', required: true, description: 'Reference designator of the first part.' },
        fromPin: { type: 'string', required: true, description: 'Pin designator on the first part.' },
        toRef: { type: 'string', required: true, description: 'Reference designator of the second part.' },
        toPin: { type: 'string', required: true, description: 'Pin designator on the second part.' },
        grid: { type: 'number', description: 'Router lattice pitch in ticks. Default 10.' },
        turnCost: { type: 'number', description: 'Extra cost of a bend, in ticks; higher values prefer fewer corners.' },
      },
      run(args, context) {
        const state = requireState(context)
        const fromRef = requireString(args, 'fromRef')
        const fromPin = requireString(args, 'fromPin')
        const toRef = requireString(args, 'toRef')
        const toPin = requireString(args, 'toPin')
        const grid = optionalNumber(args, 'grid')
        const turnCost = optionalNumber(args, 'turnCost')
        let segments = 0
        const design = state.journal.apply(`route ${fromRef}.${fromPin} to ${toRef}.${toPin}`, (current) => {
          const routed = routeAll(
            current,
            [{ from: { ref: fromRef, pin: fromPin }, to: { ref: toRef, pin: toPin } }],
            {
              ...(grid === undefined ? {} : { grid }),
              ...(turnCost === undefined ? {} : { turnCost }),
            },
          )
          if (routed.failed.length > 0) {
            throw new DesignError(
              `no clear path from ${fromRef}.${fromPin} to ${toRef}.${toPin}; move a part or wire to open a lane`,
            )
          }
          segments = routed.wires.length
          return { ...current, wires: [...current.wires, ...routed.wires] }
        })
        return `Routed ${fromRef}.${fromPin} to ${toRef}.${toPin} with ${segments} segment(s). ${formatDesign(design)}.`
      },
    },
    {
      name: 'protean_route_all',
      description:
        'Route a batch of pin-to-pin connections in one call with the obstacle-avoiding orthogonal router, keeping clear of symbol bodies.',
      parameters: {
        connections: {
          type: 'string',
          required: true,
          description:
            'JSON array of {from: {ref, pin}, to: {ref, pin}} pairs, for example [{"from":{"ref":"R1","pin":"2"},"to":{"ref":"R2","pin":"1"}}].',
        },
        grid: { type: 'number', description: 'Router lattice pitch in ticks. Default 10.' },
        turnCost: { type: 'number', description: 'Extra cost of a bend, in ticks; higher values prefer fewer corners.' },
        avoidBodies: { type: 'boolean', description: 'Avoid symbol bodies as obstacles. Default true.' },
        margin: { type: 'number', description: 'Extra search area beyond the terminals, in ticks. Default 20 lattice steps.' },
        maxNodes: { type: 'number', description: 'Upper bound on the router lattice nodes; raise it for a long detour. Default 250000.' },
        stopOnFailure: {
          type: 'boolean',
          description: 'Abort without committing any wires if any connection is unreachable. Default false.',
        },
      },
      run(args, context) {
        const state = requireState(context)
        const connections = parseConnectionsArgument(args)
        const grid = optionalNumber(args, 'grid')
        const turnCost = optionalNumber(args, 'turnCost')
        const avoidBodies = optionalBoolean(args, 'avoidBodies')
        const margin = optionalNumber(args, 'margin')
        const maxNodes = optionalNumber(args, 'maxNodes')
        const stopOnFailure = optionalBoolean(args, 'stopOnFailure') ?? false
        if (connections.length === 0) {
          return `No connections to route. ${statusLine(state)}`
        }
        const routed = routeAll(state.journal.current(), connections, {
          ...(grid === undefined ? {} : { grid }),
          ...(turnCost === undefined ? {} : { turnCost }),
          ...(avoidBodies === undefined ? {} : { avoidBodies }),
          ...(margin === undefined ? {} : { margin }),
          ...(maxNodes === undefined ? {} : { maxNodes }),
        })
        const failedList = routed.failed.map(
          (entry) => `${entry.connection.from.ref}.${String(entry.connection.from.pin)} -> ${entry.connection.to.ref}.${String(entry.connection.to.pin)}`,
        )
        if (stopOnFailure && failedList.length > 0) {
          throw new DesignError(`could not route ${failedList.join(', ')}`)
        }
        const segments = routed.wires.length
        if (segments > 0) {
          state.journal.apply(`route ${connections.length} connection(s)`, (current) => ({
            ...current,
            wires: [...current.wires, ...routed.wires],
          }))
        }
        const succeeded = connections.length - failedList.length
        const failureNote =
          failedList.length > 0 ? ` Failed (${failedList.length}): ${failedList.join(', ')}.` : ''
        return `Routed ${succeeded}/${connections.length} connection(s) with ${segments} segment(s).${failureNote} ${statusLine(state)}`
      },
    },
    {
      name: 'protean_pcb_check',
      description:
        'Validate a PCB document and run its design rule check: copper clearance, shorts on one layer, track width, via drill, tracks that leave the board, and dangling track ends. The document is passed as JSON text.',
      parameters: {
        pcb: { type: 'string', description: 'The PCB document as JSON text; omit to check the PCB built in this session.' },
        minClearance: { type: 'number', description: 'Minimum copper edge to edge clearance in ticks. Default 2.' },
        minDrill: { type: 'number', description: 'Minimum via drill diameter in ticks. Default 3.' },
        minWidth: { type: 'number', description: 'Minimum track width in ticks. Default 2.' },
      },
      run(args, context) {
        const text = optionalString(args, 'pcb')
        const pcb = text === undefined ? requirePcb(context) : parsePcb(text)
        const minClearance = optionalNumber(args, 'minClearance')
        const minDrill = optionalNumber(args, 'minDrill')
        const minWidth = optionalNumber(args, 'minWidth')
        const result = checkPcb(pcb, {
          ...(minClearance === undefined ? {} : { minClearance }),
          ...(minDrill === undefined ? {} : { minDrill }),
          ...(minWidth === undefined ? {} : { minWidth }),
        })
        const { errors, warnings, infos, footprints, tracks } = result.summary
        const head = `${errors} error(s), ${warnings} warning(s), ${infos} info — ${footprints} footprint(s), ${tracks} track(s)`
        if (result.issues.length === 0) return `${head}\nNo findings.`
        const lines = [head]
        for (const issue of result.issues) {
          lines.push(`${issue.severity.padEnd(7)} ${issue.rule}${pcbLocation(issue)} ${issue.message}`)
        }
        return lines.join('\n')
      },
    },
    {
      name: 'protean_pcb_render',
      description:
        'Render a PCB document as a standalone SVG document, with both copper layers, pads and vias. The document is passed as JSON text.',
      parameters: {
        pcb: { type: 'string', description: 'The PCB document as JSON text; omit to render the PCB built in this session.' },
        theme: { type: 'string', enum: ['light', 'dark'], description: 'Colour theme; light by default.' },
        showLabels: { type: 'boolean', description: 'Draw footprint reference labels; on by default.' },
      },
      run(args, context) {
        const text = optionalString(args, 'pcb')
        const pcb = text === undefined ? requirePcb(context) : parsePcb(text)
        const theme = optionalString(args, 'theme') === 'dark' ? 'dark' : 'light'
        const showLabels = optionalBoolean(args, 'showLabels')
        return renderPcbSvg(pcb, {
          theme,
          ...(showLabels === undefined ? {} : { showLabels }),
        })
      },
    },
    {
      name: 'protean_pcb_from_design',
      description:
        'Create a PCB from the open schematic: one footprint per physical part, taken from the package library (DIP, SOIC, SOT-23, 0603, 0805, TO-92), with pads named after the symbol pins and already assigned to their nets.',
      parameters: {
        columns: { type: 'number', description: 'How many footprints per row. Default 4.' },
        pitch: { type: 'number', description: 'Distance between footprint centres, in ticks. Default 200.' },
        packages: {
          type: 'string',
          description:
            'Package overrides as JSON text, keyed by reference designator or symbol name, for example {"R1": "0805", "C": "0603"}.',
        },
        width: { type: 'number', description: 'Explicit board width in ticks.' },
        height: { type: 'number', description: 'Explicit board height in ticks.' },
      },
      run(args, context) {
        const state = requireState(context)
        const columns = optionalNumber(args, 'columns')
        const pitch = optionalNumber(args, 'pitch')
        const packages = parsePackagesArgument(args)
        const width = optionalPositiveTicks(args, 'width', 'board.width')
        const height = optionalPositiveTicks(args, 'height', 'board.height')
        const result = pcbFromDesign(state.journal.current(), {
          ...(columns === undefined ? {} : { columns }),
          ...(pitch === undefined ? {} : { pitch }),
          ...(packages === undefined ? {} : { packages }),
          ...(width === undefined && height === undefined
            ? {}
            : {
                board: {
                  ...(width === undefined ? {} : { width }),
                  ...(height === undefined ? {} : { height }),
                },
              }),
        })
        state.pcbJournal = createJournal(result.pcb)
        const pads = result.pcb.footprints.reduce((sum, footprint) => sum + footprint.pads.length, 0)
        const notes: string[] = []
        if (result.skipped.length > 0) notes.push(`skipped ${result.skipped.join(', ')}`)
        if (result.unconnected.length > 0) notes.push(`${result.unconnected.length} pin(s) with no net`)
        return `Built a PCB with ${result.pcb.footprints.length} footprint(s) and ${pads} pad(s) on a ${result.pcb.board.width / 100} x ${result.pcb.board.height / 100} in board${notes.length > 0 ? `; ${notes.join('; ')}` : ''}.`
      },
    },
    {
      name: 'protean_pcb_status',
      description:
        'Report the PCB built in this session: board size, footprint, pad, track and via counts, a one-line design rule check summary, the connectivity status, and whether PCB undo or redo is available.',
      parameters: {},
      run(_args, context) {
        const journal = requirePcbJournal(context)
        const pcb = journal.current()
        const check = checkPcb(pcb)
        const conn = analyzePcbConnectivity(pcb)
        const connectivity =
          conn.unroutedCount === 0
            ? `0 unrouted flywire(s); ${conn.nets} multi-pad net(s) fully connected`
            : `${conn.unroutedCount} unrouted flywire(s); ${conn.nets - conn.routedNets} of ${conn.nets} multi-pad net(s) incomplete, run protean_pcb_ratsnest for the list`
        return `${describePcb(pcb)} on a ${pcb.board.width / 100} x ${pcb.board.height / 100} in board; ${check.summary.errors} error(s), ${check.summary.warnings} warning(s); ${connectivity}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_ratsnest',
      description:
        'Report the electrical connectivity of a PCB document: how many multi-pad nets it has, how many are fully connected, and one flywire per remaining unconnected pad pair, in deterministic net and pad order. The document is passed as JSON text.',
      parameters: {
        pcb: { type: 'string', description: 'The PCB document as JSON text; omit to inspect the PCB built in this session.' },
      },
      run(args, context) {
        const text = optionalString(args, 'pcb')
        const pcb = text === undefined ? requirePcb(context) : parsePcb(text)
        const conn = analyzePcbConnectivity(pcb)
        const head = `${conn.nets} multi-pad net(s); ${conn.routedNets} fully connected; ${conn.unroutedCount} unrouted flywire(s)`
        if (conn.unroutedCount === 0) {
          return `${head}\n0 unrouted flywire(s); every multi-pad net is fully connected`
        }
        const lines = [head]
        for (const flywire of conn.unrouted) {
          lines.push(
            `${flywire.net} ${flywire.from.ref}.${flywire.from.pad} -> ${flywire.to.ref}.${flywire.to.pad} ${flywire.distance} tick(s)`,
          )
        }
        return lines.join('\n')
      },
    },
    {
      name: 'protean_pcb_move_footprint',
      description:
        'Move one footprint to an absolute board position, keeping its pads where they are relative to its origin. Copper already routed to the old position is left behind, so re-route after a move.',
      parameters: {
        ref: { type: 'string', required: true, description: 'Reference designator of the footprint to move.' },
        x: { type: 'number', required: true, description: 'New footprint origin x in ticks.' },
        y: { type: 'number', required: true, description: 'New footprint origin y in ticks.' },
      },
      run(args, context) {
        const journal = requirePcbJournal(context)
        const ref = requireString(args, 'ref')
        const at = pointFrom(args)
        const pcb = journal.apply(`move ${ref}`, (current) => moveFootprint(current, ref, at))
        return `Moved ${ref} to ${at.x},${at.y}. ${describePcb(pcb)}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_rotate_footprint',
      description:
        'Rotate one footprint clockwise about its own origin by 90, 180 or 270 degrees. Pad offsets and rectangular pad sizes turn with it, so the copper shape stays correct; already-routed tracks do not follow.',
      parameters: {
        ref: { type: 'string', required: true, description: 'Reference designator of the footprint to rotate.' },
        rotation: {
          type: 'integer',
          required: true,
          enum: [90, 180, 270],
          description: 'Clockwise turn in degrees.',
        },
      },
      run(args, context) {
        const journal = requirePcbJournal(context)
        const ref = requireString(args, 'ref')
        const rotation = requireNumber(args, 'rotation')
        const pcb = journal.apply(`rotate ${ref}`, (current) => rotateFootprint(current, ref, rotation))
        return `Rotated ${ref} by ${rotation} degrees. ${describePcb(pcb)}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_route',
      description:
        'Route one pad-to-pad connection on the PCB built in this session, with an obstacle-avoiding orthogonal router that keeps clear of copper on other nets on the same layer. With allowVias it may change layers through a via when the direct layer is blocked.',
      parameters: {
        fromRef: { type: 'string', required: true, description: 'Reference designator of the footprint to start from.' },
        fromPad: { type: 'string', required: true, description: 'Pad id on that footprint.' },
        toRef: { type: 'string', required: true, description: 'Reference designator of the footprint to reach.' },
        toPad: { type: 'string', required: true, description: 'Pad id on that footprint.' },
        layer: { type: 'string', enum: ['top', 'bottom'], description: 'Copper layer; top by default. Ignored when allowVias routes from the pads\' own layers.' },
        width: { type: 'number', description: 'Track width in ticks. Default 2.' },
        clearance: { type: 'number', description: 'Keep-out distance from other nets, in ticks.' },
        allowVias: {
          type: 'boolean',
          description: 'Allow a layer change through a via and reuse a same-net via at the same point. Off by default.',
        },
        viaDrill: { type: 'number', description: 'Finished via drill diameter in ticks. Defaults to the design rule minimum (3).' },
        viaPad: { type: 'number', description: 'Via copper diameter in ticks. Default 6, raised when the drill needs more.' },
        viaCost: { type: 'number', description: 'Extra router cost of placing a via, in ticks. Default 250.' },
      },
      run(args, context) {
        const journal = requirePcbJournal(context)
        const fromRef = requireString(args, 'fromRef')
        const fromPad = requireString(args, 'fromPad')
        const toRef = requireString(args, 'toRef')
        const toPad = requireString(args, 'toPad')
        const layer = optionalString(args, 'layer')
        const width = optionalNumber(args, 'width')
        const clearance = optionalNumber(args, 'clearance')
        const allowVias = optionalBoolean(args, 'allowVias')
        const viaDrill = optionalNumber(args, 'viaDrill')
        const viaPad = optionalNumber(args, 'viaPad')
        const viaCost = optionalNumber(args, 'viaCost')
        let tracks = 0
        let vias = 0
        const pcb = journal.apply(`route ${fromRef}.${fromPad} to ${toRef}.${toPad}`, (current) => {
          const result = routePcbConnection(
            current,
            { ref: fromRef, pad: fromPad },
            { ref: toRef, pad: toPad },
            {
              ...(layer === 'bottom' ? { layer: 'bottom' as const } : {}),
              ...(width === undefined ? {} : { width }),
              ...(clearance === undefined ? {} : { clearance }),
              ...(allowVias === undefined ? {} : { allowVias }),
              ...(viaDrill === undefined ? {} : { viaDrill }),
              ...(viaPad === undefined ? {} : { viaPad }),
              ...(viaCost === undefined ? {} : { viaCost }),
            },
          )
          if (result.failed) {
            throw new Error(
              `could not route ${fromRef}.${fromPad} to ${toRef}.${toPad}: ${result.reason ?? 'unreachable'}`,
            )
          }
          tracks = result.tracks.length
          vias = result.vias.length
          return result.pcb
        })
        return `Routed ${fromRef}.${fromPad} to ${toRef}.${toPad} with ${tracks} track segment(s) and ${vias} via(s). ${describePcb(pcb)}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_route_all',
      description:
        'Route every pad of the selected nets on the PCB built in this session, following a minimum spanning tree per net and avoiding copper on other nets. With allowVias it may change layers through vias; failed edges are reported and, with stopOnFailure, the board is left untouched.',
      parameters: {
        nets: {
          type: 'string',
          description:
            'JSON array of net names to route, for example ["GND", "VCC"]. Omit to route every net that has at least two pads.',
        },
        layer: { type: 'string', enum: ['top', 'bottom'], description: 'Copper layer for single-layer routing; top by default. Ignored when allowVias routes from the pads\' own layers.' },
        width: { type: 'number', description: 'Track width in ticks. Default 2.' },
        clearance: { type: 'number', description: 'Keep-out distance from other nets, in ticks.' },
        allowVias: { type: 'boolean', description: 'Allow vias and reuse a same-net via at the same point. Off by default.' },
        viaDrill: { type: 'number', description: 'Finished via drill diameter in ticks. Defaults to the design rule minimum (3).' },
        viaPad: { type: 'number', description: 'Via copper diameter in ticks. Default 6, raised when the drill needs more.' },
        viaCost: { type: 'number', description: 'Extra router cost of placing a via, in ticks. Default 250.' },
        stopOnFailure: {
          type: 'boolean',
          description: 'Abort without committing any copper when any edge cannot be routed. Default false.',
        },
      },
      run(args, context) {
        const journal = requirePcbJournal(context)
        const nets = parseNetsArgument(args)
        const layer = optionalString(args, 'layer')
        const width = optionalNumber(args, 'width')
        const clearance = optionalNumber(args, 'clearance')
        const allowVias = optionalBoolean(args, 'allowVias')
        const viaDrill = optionalNumber(args, 'viaDrill')
        const viaPad = optionalNumber(args, 'viaPad')
        const viaCost = optionalNumber(args, 'viaCost')
        const stopOnFailure = optionalBoolean(args, 'stopOnFailure') ?? false
        const result = routeAllPcb(journal.current(), {
          ...(nets === undefined ? {} : { nets }),
          ...(layer === 'bottom' ? { layer: 'bottom' as const } : {}),
          ...(width === undefined ? {} : { width }),
          ...(clearance === undefined ? {} : { clearance }),
          ...(allowVias === undefined ? {} : { allowVias }),
          ...(viaDrill === undefined ? {} : { viaDrill }),
          ...(viaPad === undefined ? {} : { viaPad }),
          ...(viaCost === undefined ? {} : { viaCost }),
          stopOnFailure,
        })
        const failedList = result.failed.map(
          (entry) =>
            `${entry.net} ${entry.from.ref}.${entry.from.pad} -> ${entry.to.ref}.${entry.to.pad} (${entry.reason})`,
        )
        if (stopOnFailure && failedList.length > 0) {
          throw new DesignError(`could not route ${failedList.join(', ')}; the board was left unchanged`)
        }
        const total = result.routed + result.failed.length
        const pcb =
          result.tracks.length > 0 || result.vias.length > 0
            ? journal.apply(`route PCB net(s)`, () => result.pcb)
            : journal.current()
        if (total === 0) {
          return `No net has at least two pads to route. ${describePcb(pcb)}. ${describePcbHistory(journal)}.`
        }
        const failureNote =
          failedList.length > 0 ? ` Failed (${failedList.length}): ${failedList.join(', ')}.` : ''
        return `Routed ${result.routed}/${total} spanning edge(s) with ${result.tracks.length} new track segment(s) and ${result.vias.length} new via(s).${failureNote} ${describePcb(pcb)}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_undo',
      description: 'Step the PCB built in this session back one edit, without touching the schematic history.',
      parameters: {},
      run(_args, context) {
        const journal = requirePcbJournal(context)
        if (!journal.undo()) return 'There is nothing to undo on the PCB.'
        return `Undid the last PCB edit. ${describePcb(journal.current())}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_redo',
      description: 'Step the PCB built in this session forward one undone edit, without touching the schematic history.',
      parameters: {},
      run(_args, context) {
        const journal = requirePcbJournal(context)
        if (!journal.redo()) return 'There is nothing to redo on the PCB.'
        return `Redid the last undone PCB edit. ${describePcb(journal.current())}. ${describePcbHistory(journal)}.`
      },
    },
    {
      name: 'protean_pcb_export',
      description:
        'Return the PCB built in this session as canonical JSON text, so it can be saved to a file.',
      parameters: {},
      run(_args, context) {
        return serializePcb(requirePcb(context))
      },
    },
    {
      name: 'protean_diff',
      description:
        'Compare two revisions of the schematic and report what changed, separating document changes (parts added, removed, moved or revalued) from meaning changes (a pin moved to another net, a net split, merged or renamed).',
      parameters: {
        before: { type: 'string', description: 'An earlier design as JSON text, typically from protean_export.' },
        after: { type: 'string', description: 'A later design as JSON text; omit to compare against the design open in this session.' },
      },
      run(args, context) {
        const beforeText = optionalString(args, 'before')
        const afterText = optionalString(args, 'after')
        if (beforeText === undefined && afterText === undefined) {
          throw new Error('pass at least one design to compare, as JSON text: before, after, or both')
        }
        const state = sessions.get(context.sessionKey)
        const current = state?.journal.current()
        const before = beforeText === undefined ? current : parseDesign(beforeText)
        const after = afterText === undefined ? current : parseDesign(afterText)
        if (!before || !after) {
          throw new Error('no design is open in this session; pass both before and after as JSON text')
        }
        return formatDesignDiff(diffDesigns(before, after))
      },
    },
    {
      name: 'protean_render',
      description:
        'Render the schematic as a standalone SVG document. Save the returned text to a file and open it, or embed it where an image is accepted.',
      parameters: {
        theme: { type: 'string', enum: ['light', 'dark'], description: 'Colour theme; light by default.' },
        padding: { type: 'number', description: 'Margin around the drawing in ticks; 60 by default.' },
      },
      run(args, context) {
        const state = requireState(context)
        const theme = optionalString(args, 'theme') === 'dark' ? 'dark' : 'light'
        const padding = optionalNumber(args, 'padding')
        return renderSvg(state.journal.current(), {
          theme,
          ...(padding === undefined ? {} : { padding }),
        })
      },
    },
    {
      name: 'protean_export',
      description:
        'Return the whole schematic as JSON text, so it can be saved to a file. The document is canonical: the same design always serializes to the same bytes.',
      parameters: {},
      run(_args, context) {
        return serializeDesign(requireState(context).journal.current())
      },
    },
    {
      name: 'protean_export_edif',
      description:
        'Export the schematic as a graphical EDIF 2.0.0 document in the OrCAD dialect that Proteus 9 imports through File > Import ECAD Files. Save the returned text as a .edf file and import it there to open this circuit in Proteus. The imported netlist is compared by Proteus against the one in the file, so a clean import means the connectivity survived.',
      parameters: {
        name: {
          type: 'string',
          description: 'Design name written into the document (the project and library name); PROTEAN by default.',
        },
      },
      run(args, context) {
        const design = requireState(context).journal.current()
        const name = optionalString(args, 'name')
        return exportEdif(design, name ? { name } : {})
      },
    },
    {
      name: 'protean_export_adi',
      description:
        'Return a Proteus ASCII Data Import script that assigns the built-in simulator model to every part whose symbol has a matching Proteus primitive (LOGICSTATE, LOGICPROBE, NOT, AND_2, NAND_2, OR_3 ...). After importing the EDIF file, apply this with Tools > ASCII Data Import Tool in Proteus; without it the imported parts are plain library devices and simulation reports "No model specified".',
      parameters: {},
      run(_args, context) {
        return exportProteusAdi(requireState(context).journal.current())
      },
    },
    {
      name: 'protean_import',
      description:
        'Replace the open schematic with a design document previously produced by protean_export.',
      parameters: {
        design: { type: 'string', required: true, description: 'The design JSON text.' },
      },
      run(args, context) {
        const design = parseDesign(requireString(args, 'design'))
        const state: SessionState = { journal: createJournal(design), title: 'imported', pcbJournal: null }
        putState(context, state)
        return `Imported a design. ${statusLine(state)}`
      },
    },
    {
      name: 'protean_undo',
      description: 'Step the schematic back one edit.',
      parameters: {},
      run(_args, context) {
        const state = requireState(context)
        return state.journal.undo()
          ? `Undone. ${statusLine(state)}`
          : 'There is nothing to undo.'
      },
    },
    {
      name: 'protean_redo',
      description: 'Step the schematic forward one undone edit.',
      parameters: {},
      run(_args, context) {
        const state = requireState(context)
        return state.journal.redo()
          ? `Redone. ${statusLine(state)}`
          : 'There is nothing to redo.'
      },
    },
  ]
}

/** Every tool name this package registers, for documentation and tests. */
export const TOOL_NAMES: readonly string[] = Object.freeze(
  createToolSpecs().map((spec) => spec.name),
)
