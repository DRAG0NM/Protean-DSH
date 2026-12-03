/**
 * Headless four-value logic simulation.
 *
 * The sheet is treated as a combinational network: every net carries one of
 * `0`, `1`, `X` (unknown) or `Z` (nothing drives it). One round evaluates every
 * driver from the net levels of the previous round, then resolves each net from
 * its drivers. The result is a pure function of the document: no cell state is
 * kept between calls, so the same design always simulates to the same bytes.
 *
 * Termination has two paths:
 *
 * - a round leaves every net unchanged, which is a fixpoint (`converged: true`);
 * - the produced level vector repeats one seen before, which proves the
 *   network is cycling. That is reported as `oscillation` without waiting for
 *   the iteration cap, because a ring oscillator would otherwise only hit the
 *   cap and look like a slow convergence.
 *
 * Nets without a permanent driver start at `0`. A definite seed is what lets an
 * odd ring of inverting gates cycle; starting everything at `Z` or `X` would
 * collapse such a ring into a misleading all-`X` fixpoint. Permanent drivers
 * (supply flags and stimuli) are resolved before the first round so the supply
 * rails do not have to settle first.
 *
 * @module protean/engine/sim/simulate
 */

import { partSymbolName, type Design, type DesignPart } from '../design.ts'
import { deriveNetlist, type Net } from '../nets.ts'
import { compareNatural } from '../util.ts'
import { evaluateGate, nand, resolve, type LogicLevel, type ResolvedLevel } from './logic.ts'
import {
  modelForSymbol,
  stimulusLevel,
  unsupportedOutputsFor,
  type PartModel,
} from './models.ts'

/** Options accepted by {@link simulate}. */
export interface SimOptions {
  /** Overrides the level of a `LOGICSTATE` part, keyed by reference designator. */
  states?: Record<string, '0' | '1'>
  /** Iteration limit; defaults to {@link DEFAULT_MAX_ITERATIONS}. */
  maxIterations?: number
}

/** One driver attached to a net. */
export interface SimDriver {
  ref: string
  /** Output pin doing the driving. */
  pin: string
  level: LogicLevel
}

/** A net with its settled level and every driver on it. */
export interface SimNet {
  name: string
  level: LogicLevel
  drivers: SimDriver[]
}

/** One output pin of a simulated part. */
export interface SimPartOutput {
  pin: string
  /** Net the pin landed on, or `null` when it is stranded. */
  net: string | null
  level: LogicLevel
}

/** A part that drives at least one net, with the level of each output. */
export interface SimPart {
  ref: string
  symbol: string
  outputs: SimPartOutput[]
}

/** Everything the simulator can report about a design. */
export type SimDiagnosticCode =
  | 'contention'
  | 'floating-input'
  | 'oscillation'
  | 'unsupported-part'
  | 'unpowered-part'

/** One finding about the network. */
export interface SimDiagnostic {
  code: SimDiagnosticCode
  message: string
  net?: string
  ref?: string
  pin?: string
}

/** Result of one simulation run. */
export interface SimResult {
  converged: boolean
  iterations: number
  nets: SimNet[]
  parts: SimPart[]
  diagnostics: SimDiagnostic[]
}

/** Iteration limit used when the caller does not pick one. */
export const DEFAULT_MAX_ITERATIONS = 100

const PIN_SEPARATOR = '\u0000'

function pinKey(ref: string, pin: string): string {
  return `${ref}${PIN_SEPARATOR}${pin}`
}

/** A part that has a driver model. */
interface ModeledPart {
  ref: string
  symbol: string
  part: DesignPart
  model: PartModel
}

/** Everything one evaluation round produced. */
interface RoundResult {
  /** Net levels this round resolved to. */
  levels: LogicLevel[]
  /** Full resolution of each net, including the contention flag. */
  resolved: ResolvedLevel[]
  /** Drivers grouped by net index. */
  drivers: SimDriver[][]
  /** Output level of every modelled pin, keyed by {@link pinKey}. */
  outputs: Map<string, LogicLevel>
}

function normalizeMaxIterations(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 1) return DEFAULT_MAX_ITERATIONS
  return Math.floor(numeric)
}

function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

/**
 * Simulate `design` and report every net, modelled output and diagnostic.
 *
 * See the module documentation for the evaluation and termination rules.
 */
export function simulate(design: Design, options: SimOptions = {}): SimResult {
  const netlist = deriveNetlist(design)
  const states = options.states ?? {}
  const maxIterations = normalizeMaxIterations(options.maxIterations)

  // Sort nets so the level vector, and therefore the whole result, is stable.
  // The anchor breaks ties: duplicate names are legal, because two unconnected
  // islands may each carry a power flag called `VCC`.
  const nets: Net[] = [...netlist.nets].sort(
    (a, b) =>
      compareNatural(a.name, b.name) || a.anchor.y - b.anchor.y || a.anchor.x - b.anchor.x,
  )
  const netCount = nets.length

  // Pins are the reliable way to find a net's index; names can be duplicated.
  const netOfPin = new Map<string, number>()
  nets.forEach((net, index) => {
    for (const pin of net.pins) netOfPin.set(pinKey(pin.ref, pin.pin), index)
  })

  const parts: DesignPart[] = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  const modeled: ModeledPart[] = []
  for (const part of parts) {
    const model = modelForSymbol(part.symbol)
    if (!model) continue
    modeled.push({ ref: part.ref, symbol: model.symbol, part, model })
  }

  const levelAt = (levels: readonly LogicLevel[], netIndex: number | undefined): LogicLevel =>
    netIndex === undefined ? 'Z' : levels[netIndex] ?? 'Z'

  const evaluate = (current: readonly LogicLevel[]): RoundResult => {
    const drivers: SimDriver[][] = Array.from({ length: netCount }, () => [])
    const outputs = new Map<string, LogicLevel>()
    for (const entry of modeled) {
      const power = entry.model.power
      const powered = power
        ? levelAt(current, netOfPin.get(pinKey(entry.ref, power.vcc))) === '1' &&
          levelAt(current, netOfPin.get(pinKey(entry.ref, power.gnd))) === '0'
        : true
      for (const driver of entry.model.drivers) {
        let level: LogicLevel
        if (driver.kind === 'fixed') {
          level = driver.level
        } else if (driver.kind === 'stimulus') {
          level = stimulusLevel(entry.part, states)
        } else if (driver.kind === 'nand') {
          const inputA = levelAt(current, netOfPin.get(pinKey(entry.ref, driver.inputs[0])))
          const inputB = levelAt(current, netOfPin.get(pinKey(entry.ref, driver.inputs[1])))
          level = powered ? nand(inputA, inputB) : 'X'
        } else {
          const gateInputs = driver.inputs.map((pin) =>
            levelAt(current, netOfPin.get(pinKey(entry.ref, pin))),
          )
          level = powered ? evaluateGate(driver.gate, gateInputs) : 'X'
        }
        outputs.set(pinKey(entry.ref, driver.output), level)
        const outputNet = netOfPin.get(pinKey(entry.ref, driver.output))
        if (outputNet !== undefined) {
          drivers[outputNet].push({ ref: entry.ref, pin: driver.output, level })
        }
      }
    }
    const resolved = drivers.map((entries) => resolve(entries.map((driver) => driver.level)))
    return { levels: resolved.map((entry) => entry.level), resolved, drivers, outputs }
  }

  // Permanent drivers decide the first vector. Every other net starts at `0`.
  const seed: LogicLevel[][] = Array.from({ length: netCount }, () => [])
  for (const entry of modeled) {
    for (const driver of entry.model.drivers) {
      if (driver.kind === 'nand' || driver.kind === 'gate') continue
      const outputNet = netOfPin.get(pinKey(entry.ref, driver.output))
      if (outputNet === undefined) continue
      seed[outputNet].push(
        driver.kind === 'fixed' ? driver.level : stimulusLevel(entry.part, states),
      )
    }
  }
  let levels: LogicLevel[] = seed.map((fixed) => (fixed.length > 0 ? resolve(fixed).level : '0'))

  // The first vector counts as seen: a network that returns to it is a cycle.
  const seen = new Map<string, number>()
  seen.set(levels.join('|'), 0)
  let iterations = 0
  let converged = false
  let cycleLength = 0
  let round: RoundResult | undefined

  while (iterations < maxIterations) {
    iterations += 1
    round = evaluate(levels)
    const next = round.levels
    const stable =
      next.length === levels.length && next.every((level, index) => level === levels[index])
    levels = next
    if (stable) {
      converged = true
      break
    }
    const key = levels.join('|')
    const firstSeen = seen.get(key)
    if (firstSeen !== undefined) {
      cycleLength = iterations - firstSeen
      break
    }
    seen.set(key, iterations)
  }

  if (!round) {
    // normalizeMaxIterations guarantees at least one round.
    throw new Error('simulation ran no iterations')
  }
  const last = round
  const diagnostics: SimDiagnostic[] = []

  // A net with both strong values is a short; the driver list explains it.
  nets.forEach((net, index) => {
    const resolved = last.resolved[index]
    if (!resolved?.contention) return
    const drivers = last.drivers[index]
      .map((driver) => `${driver.ref}.${driver.pin}=${driver.level}`)
      .join(', ')
    diagnostics.push({
      code: 'contention',
      message: `net ${net.name} is driven to both 0 and 1 (${drivers}); its level is X`,
      net: net.name,
    })
  })

  // Every gate input must be decided by a driver; Z means it floats.
  for (const entry of modeled) {
    for (const driver of entry.model.drivers) {
      if (driver.kind !== 'nand') continue
      for (const pin of driver.inputs) {
        const netIndex = netOfPin.get(pinKey(entry.ref, pin))
        if (levelAt(levels, netIndex) !== 'Z') continue
        if (netIndex === undefined) {
          diagnostics.push({
            code: 'floating-input',
            message: `${entry.ref} pin ${pin} is a logic input that is not connected to any net`,
            ref: entry.ref,
            pin,
          })
        } else {
          diagnostics.push({
            code: 'floating-input',
            message: `${entry.ref} pin ${pin} is a logic input on net ${nets[netIndex].name}, which floats at Z with no driver`,
            net: nets[netIndex].name,
            ref: entry.ref,
            pin,
          })
        }
      }
    }
  }

  // An IC that is not on its rails cannot produce meaningful output levels.
  for (const entry of modeled) {
    const power = entry.model.power
    if (!power) continue
    const vccIndex = netOfPin.get(pinKey(entry.ref, power.vcc))
    const gndIndex = netOfPin.get(pinKey(entry.ref, power.gnd))
    const vcc = levelAt(levels, vccIndex)
    const gnd = levelAt(levels, gndIndex)
    if (vcc === '1' && gnd === '0') continue
    const describe = (netIndex: number | undefined, level: LogicLevel): string =>
      netIndex === undefined ? `no net (${level})` : `net ${nets[netIndex].name} (${level})`
    diagnostics.push({
      code: 'unpowered-part',
      message: `${entry.ref} is not powered: VCC pin ${power.vcc} is on ${describe(vccIndex, vcc)}, GND pin ${power.gnd} is on ${describe(gndIndex, gnd)}; its outputs are X`,
      ref: entry.ref,
    })
  }

  // Parts with a logic role but no model are named so the result is not read as
  // complete. The simulator never guesses what an NE555 would do.
  for (const part of parts) {
    const outputs = unsupportedOutputsFor(part.symbol)
    if (!outputs) continue
    const symbol = partSymbolName(part)
    for (const pin of outputs) {
      const netIndex = netOfPin.get(pinKey(part.ref, pin))
      const diagnostic: SimDiagnostic = {
        code: 'unsupported-part',
        message: `${part.ref} pin ${pin} is an output of ${symbol}, which this simulator does not model; its level is not simulated`,
        ref: part.ref,
        pin,
      }
      if (netIndex !== undefined) diagnostic.net = nets[netIndex].name
      diagnostics.push(diagnostic)
    }
  }

  if (!converged) {
    diagnostics.push({
      code: 'oscillation',
      message:
        cycleLength > 0
          ? `the net levels repeat a vector seen ${cycleLength} iteration(s) earlier, so the circuit never settles (ring oscillator?)`
          : `the net levels kept changing for ${maxIterations} iteration(s) without repeating; raise maxIterations`,
    })
  }

  diagnostics.sort(
    (a, b) =>
      compareText(a.code, b.code) ||
      compareNatural(a.ref ?? '', b.ref ?? '') ||
      compareNatural(a.net ?? '', b.net ?? '') ||
      compareNatural(a.pin ?? '', b.pin ?? '') ||
      compareText(a.message, b.message),
  )

  const simNets: SimNet[] = nets.map((net, index) => ({
    name: net.name,
    level: levels[index] ?? 'Z',
    drivers: [...last.drivers[index]]
      .sort((a, b) => compareNatural(a.ref, b.ref) || compareNatural(a.pin, b.pin)),
  }))

  const simParts: SimPart[] = modeled.map((entry) => ({
    ref: entry.ref,
    symbol: entry.symbol,
    outputs: entry.model.drivers
      .map((driver) => {
        const outputNet = netOfPin.get(pinKey(entry.ref, driver.output))
        return {
          pin: driver.output,
          net: outputNet === undefined ? null : nets[outputNet].name,
          level: last.outputs.get(pinKey(entry.ref, driver.output)) ?? 'Z',
        }
      })
      .sort((a, b) => compareNatural(a.pin, b.pin)),
  }))

  return { converged, iterations, nets: simNets, parts: simParts, diagnostics }
}
