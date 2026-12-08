/**
 * Clocked simulation: the combinational fixed point repeated cycle by cycle.
 *
 * The evaluator in `./simulate.ts` has no notion of time; it answers *what is
 * the level of every net for these inputs*. This module adds the one piece of
 * time a digital circuit needs to be interesting: a rising clock edge and
 * edge-triggered state that survives from cycle to cycle. One cycle is two
 * phases:
 *
 * 1. settle the network with every `CLOCK` source low, so a data input already
 *    reflects the settled network when the edge arrives;
 * 2. raise the clock, latch the D level each flip-flop saw before the edge
 *    (asynchronous CLR/PRE dominate the edge), settle again with the new state
 *    held fixed, and record every net.
 *
 * The order is load-bearing. Updating state before the second settle makes a
 * toggle flip-flop (QN wired back to D) flip twice per edge instead of once;
 * raising the clock before settling low would latch a value a phase too old.
 *
 * State never changes while a settle runs: every phase receives a snapshot and
 * the state is replaced only after the post-edge settle, so the fixed-point
 * iterations inside one phase cannot ring the flip-flops.
 *
 * A 74HC74 starts at Q=0. That is the only deterministic power-on state the
 * model can assume; drive CLR or PRE low if a circuit needs a different start.
 *
 * Inputs that are not driven are four-value level `Z`, and the flip-flop treats
 * them as follows: an undriven CLR/PRE is deasserted (its active level is the
 * opposite of its idle level, so a floating pin is not accidentally clearing
 * the part), an undriven D latches `X`, and an undriven CLK produces no edge.
 * A pin that is wired to a net that nothing drives is reported as a
 * `floating-input` finding; a pin that is not wired at all is not a net and is
 * left to the design review instead.
 *
 * The edge is one sample, not a race: D, CLR and PRE are all read from the same
 * settled clock-low snapshot, and the clock-high settle with the old state only
 * decides whether a rising edge actually reaches each clock pin.
 *
 * @module protean/engine/sim/clocked
 */

import { partSymbolName, type Design, type DesignPart } from '../design.ts'
import { deriveNetlist, type Net } from '../nets.ts'
import { compareNatural } from '../util.ts'
import { not, resolve, type LogicLevel, type ResolvedLevel } from './logic.ts'
import {
  driverInputs,
  evaluateDriver,
  modelForSymbol,
  sequentialModelForSymbol,
  stimulusLevel,
  unsupportedOutputsFor,
  type PartModel,
  type PowerModel,
  type MachineState,
  type SequentialPartModel,
  type StateMachineContext,
  type StrongLevel,
} from './models.ts'
import type { SimDiagnostic, SimDriver } from './simulate.ts'

/** Options accepted by {@link simulateClocked}. */
export interface ClockedOptions {
  /** Number of clock cycles to sample; defaults to {@link DEFAULT_CLOCKED_CYCLES}. */
  cycles?: number
  /** Overrides the level of a `LOGICSTATE` part, keyed by reference designator. */
  states?: Record<string, '0' | '1'>
  /** Iteration limit for one settle phase; defaults to 100. */
  settleIterations?: number
}

/** One sampled clock cycle. */
export interface ClockedSample {
  /** Cycle number, starting at 1. */
  cycle: number
  /** Clock level when the sample was taken: the high phase, so `1`. */
  clock: LogicLevel
  /** Every net of the design, sorted deterministically. */
  nets: Array<{ name: string; level: LogicLevel }>
}

/** Result of one clocked simulation run. */
export interface ClockedResult {
  /** Number of cycles that were sampled. */
  cycles: number
  samples: ClockedSample[]
  diagnostics: SimDiagnostic[]
  /** True only when every settle phase of every cycle converged. */
  settled: boolean
}

/** Cycle count used when the caller does not pick one. */
export const DEFAULT_CLOCKED_CYCLES = 8

/** Iteration limit for one settle phase when the caller does not pick one. */
const DEFAULT_SETTLE_ITERATIONS = 100

/** Upper bound on the sampled cycles, so a tool call cannot hang the run. */
const MAX_CLOCKED_CYCLES = 1000

const PIN_SEPARATOR = '\u0000'

/** Latch state: the Q level of every flip-flop unit, keyed by ref and unit. */
type FlipFlopState = Map<string, LogicLevel>

/**
 * Everything a settle phase must see: flip-flop levels and whole state-machine
 * states. It is snapshotted per phase and only the edge replaces it, so a
 * fixed-point iteration can never advance a counter or shift a register.
 */
interface StateSnapshot {
  flops: ReadonlyMap<string, LogicLevel>
  machines: ReadonlyMap<string, MachineState>
}

/** A part that has a combinational driver model. */
interface ModeledPart {
  ref: string
  symbol: string
  part: DesignPart
  model: PartModel
}

/** A part that carries a sequential (edge-triggered) model. */
interface ClockedPart {
  ref: string
  part: DesignPart
  model: SequentialPartModel
}

/** A part whose outputs the simulator does not model. */
interface UnsupportedPart {
  part: DesignPart
  symbol: string
  pins: readonly string[]
}

/** Everything one evaluation round produced. */
interface SettleRound {
  /** Net levels this round resolved to. */
  levels: LogicLevel[]
  /** Full resolution of each net, including the contention flag. */
  resolved: ResolvedLevel[]
  /** Drivers grouped by net index. */
  drivers: SimDriver[][]
}

/** One fixed-point settle of the combinational network. */
interface SettleResult extends SettleRound {
  converged: boolean
}

function pinKey(ref: string, pin: string): string {
  return `${ref}${PIN_SEPARATOR}${pin}`
}

function stateKey(ref: string, unit: number): string {
  return `${ref}${PIN_SEPARATOR}${unit}`
}

function compareText(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function normalizeCycles(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 1) return DEFAULT_CLOCKED_CYCLES
  return Math.min(Math.floor(numeric), MAX_CLOCKED_CYCLES)
}

function normalizeSettleIterations(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 1) return DEFAULT_SETTLE_ITERATIONS
  return Math.floor(numeric)
}

/**
 * A latched data level: a clean `0`/`1` drives the output, an unknown or
 * undriven input latches `X` because the flip-flop cannot know what it saw.
 */
function latchLevel(level: LogicLevel): LogicLevel {
  return level === '0' || level === '1' ? level : 'X'
}

/**
 * Simulate `design` for a number of clocked cycles.
 *
 * Every cycle samples the network after its rising edge. See the module
 * documentation for the phase order and the state rules.
 */
export function simulateClocked(design: Design, options: ClockedOptions = {}): ClockedResult {
  const netlist = deriveNetlist(design)
  const states = options.states ?? {}
  const cycles = normalizeCycles(options.cycles)
  const settleIterations = normalizeSettleIterations(options.settleIterations)

  // Sort nets so the sampled vector, and therefore the whole result, is stable.
  // The anchor breaks ties: two unconnected islands may each be called `VCC`.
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
  const clockParts: DesignPart[] = []
  const clockedParts: ClockedPart[] = []
  const unsupported: UnsupportedPart[] = []
  for (const part of parts) {
    const symbol = partSymbolName(part)
    if (symbol === 'CLOCK') {
      clockParts.push(part)
      continue
    }
    // A sequential part is latched by this module, not by the combinational
    // driver table, so it is collected before the generic model lookup.
    const sequential = sequentialModelForSymbol(part.symbol)
    if (sequential) {
      clockedParts.push({ ref: part.ref, part, model: sequential })
      continue
    }
    const model = modelForSymbol(part.symbol)
    if (model) {
      modeled.push({ ref: part.ref, symbol: model.symbol, part, model })
      continue
    }
    const unsupportedPins = unsupportedOutputsFor(part.symbol)
    if (unsupportedPins) unsupported.push({ part, symbol, pins: unsupportedPins })
  }

  const levelAt = (levels: readonly LogicLevel[], netIndex: number | undefined): LogicLevel =>
    netIndex === undefined ? 'Z' : (levels[netIndex] ?? 'Z')

  const readPin = (levels: readonly LogicLevel[], ref: string, pin: string): LogicLevel =>
    levelAt(levels, netOfPin.get(pinKey(ref, pin)))

  const isPowered = (ref: string, power: PowerModel, levels: readonly LogicLevel[]): boolean =>
    readPin(levels, ref, power.vcc) === '1' && readPin(levels, ref, power.gnd) === '0'

  // Permanent drivers decide the first vector of a settle. Every other net
  // starts at `0`, exactly like the combinational evaluator.
  const seedFor = (clockLevel: StrongLevel): LogicLevel[] => {
    const fixed: LogicLevel[][] = Array.from({ length: netCount }, () => [])
    for (const entry of modeled) {
      for (const driver of entry.model.drivers) {
        if (driver.kind !== 'fixed' && driver.kind !== 'stimulus') continue
        const netIndex = netOfPin.get(pinKey(entry.ref, driver.output))
        if (netIndex === undefined) continue
        fixed[netIndex].push(
          driver.kind === 'fixed' ? driver.level : stimulusLevel(entry.part, states),
        )
      }
    }
    for (const part of clockParts) {
      const netIndex = netOfPin.get(pinKey(part.ref, '1'))
      if (netIndex !== undefined) fixed[netIndex].push(clockLevel)
    }
    return fixed.map((levels) => (levels.length > 0 ? resolve(levels).level : '0'))
  }

  // One evaluation round. Sequential state is read from the snapshot and is
  // never changed here: a phase cannot advance a latch, only the edge can.
  const evaluate = (
    levels: readonly LogicLevel[],
    snapshot: StateSnapshot,
    clockLevel: StrongLevel,
  ): SettleRound => {
    const drivers: SimDriver[][] = Array.from({ length: netCount }, () => [])
    const drive = (ref: string, pin: string, level: LogicLevel): void => {
      const netIndex = netOfPin.get(pinKey(ref, pin))
      if (netIndex !== undefined) drivers[netIndex].push({ ref, pin, level })
    }
    for (const entry of modeled) {
      const power = entry.model.power
      const powered = power ? isPowered(entry.ref, power, levels) : true
      for (const driver of entry.model.drivers) {
        const level = evaluateDriver(
          driver,
          entry.part,
          (pin) => readPin(levels, entry.ref, pin),
          powered,
          states,
        )
        drive(entry.ref, driver.output, level)
      }
    }
    for (const part of clockParts) drive(part.ref, '1', clockLevel)
    for (const entry of clockedParts) {
      const power = entry.model.power
      const powered = power ? isPowered(entry.ref, power, levels) : true
      if (entry.model.kind === 'flipflops') {
        entry.model.units.forEach((unit, unitIndex) => {
          const stored = snapshot.flops.get(stateKey(entry.ref, unitIndex)) ?? '0'
          const q: LogicLevel = powered ? stored : 'X'
          drive(entry.ref, unit.q, q)
          drive(entry.ref, unit.qn, not(q))
        })
      } else {
        const machine = snapshot.machines.get(entry.ref) ?? entry.model.initial
        const outputs = entry.model.evaluate(
          machine,
          (pin) => readPin(levels, entry.ref, pin),
          powered,
        )
        for (const pin of entry.model.outputs) drive(entry.ref, pin, outputs[pin] ?? 'X')
      }
    }
    const resolved = drivers.map((entries) => resolve(entries.map((driver) => driver.level)))
    return { levels: resolved.map((entry) => entry.level), resolved, drivers }
  }

  /** Settle the combinational network to a fixed point with the clock fixed. */
  const settle = (clockLevel: StrongLevel, snapshot: StateSnapshot): SettleResult => {
    let levels = seedFor(clockLevel)
    const seen = new Set<string>([levels.join('|')])
    let round = evaluate(levels, snapshot, clockLevel)
    let converged = false
    for (let iteration = 1; ; iteration += 1) {
      if (round.levels.every((level, index) => level === levels[index])) {
        converged = true
        break
      }
      levels = round.levels
      const key = levels.join('|')
      if (seen.has(key)) break
      seen.add(key)
      if (iteration >= settleIterations) break
      round = evaluate(levels, snapshot, clockLevel)
    }
    return { levels: round.levels, resolved: round.resolved, drivers: round.drivers, converged }
  }

  const describeDrivers = (entries: readonly SimDriver[]): string =>
    entries.map((driver) => `${driver.ref}.${driver.pin}=${driver.level}`).join(', ')

  const diagnostics: SimDiagnostic[] = []

  // A contended net is worth reporting whichever phase exposed it: a short that
  // only appears while the clock is low is still a short.
  const collectContention = (result: SettleResult): void => {
    nets.forEach((net, index) => {
      if (!result.resolved[index]?.contention) return
      diagnostics.push({
        code: 'contention',
        message: `net ${net.name} is driven to both 0 and 1 (${describeDrivers(
          result.drivers[index] ?? [],
        )}); its level is X`,
        net: net.name,
      })
    })
  }

  const samples: ClockedSample[] = []
  let settled = true
  const flopState: FlipFlopState = new Map()
  const machineState = new Map<string, MachineState>()
  for (const entry of clockedParts) {
    if (entry.model.kind === 'flipflops') {
      for (let unitIndex = 0; unitIndex < entry.model.units.length; unitIndex += 1) {
        flopState.set(stateKey(entry.ref, unitIndex), '0')
      }
    } else {
      machineState.set(entry.ref, entry.model.initial)
    }
  }
  let state: StateSnapshot = { flops: flopState, machines: machineState }
  let finalLevels: LogicLevel[] = []

  for (let cycle = 1; cycle <= cycles; cycle += 1) {
    // Phase one: clock low. The data inputs already reflect this settle.
    const low = settle('0', state)
    // The clock is raised with the old state; this tells us which clock pins
    // actually see a rising edge (a clock pin tied high or driven through a
    // gate may not move at all).
    const edge = settle('1', state)
    if (!low.converged || !edge.converged) settled = false

    // The edge itself: one state update per cycle, computed from the settled
    // low phase and then frozen for the rest of the cycle.
    const nextFlops: FlipFlopState = new Map(state.flops)
    const nextMachines = new Map(state.machines)
    for (const entry of clockedParts) {
      if (entry.model.kind === 'flipflops') {
        entry.model.units.forEach((unit, unitIndex) => {
          const key = stateKey(entry.ref, unitIndex)
          const current = state.flops.get(key) ?? '0'
          const clear = readPin(low.levels, entry.ref, unit.clear)
          const preset = readPin(low.levels, entry.ref, unit.preset)
          const clockLow = readPin(low.levels, entry.ref, unit.clock)
          const clockHigh = readPin(edge.levels, entry.ref, unit.clock)
          let nextQ: LogicLevel
          if (clear === '0' && preset === '0') {
            // The silicon forbids both asynchronous inputs active at once; the
            // model reports it and leaves the outputs undetermined.
            nextQ = 'X'
            diagnostics.push({
              code: 'contention',
              message: `${entry.ref} CLR pin ${unit.clear} and PRE pin ${unit.preset} are both low at the same time, which is not a legal ${entry.model.symbol} state; Q and QN are X`,
              ref: entry.ref,
            })
          } else if (clear === '0') {
            nextQ = '0'
          } else if (preset === '0') {
            nextQ = '1'
          } else if (clear === 'X' || preset === 'X') {
            nextQ = 'X'
          } else if (clockLow === '0' && clockHigh === '1') {
            nextQ = latchLevel(readPin(low.levels, entry.ref, unit.data))
          } else {
            nextQ = current
          }
          nextFlops.set(key, nextQ)
        })
      } else {
        const current = state.machines.get(entry.ref) ?? entry.model.initial
        const context: StateMachineContext = {
          low: (pin) => readPin(low.levels, entry.ref, pin),
          high: (pin) => readPin(edge.levels, entry.ref, pin),
          rising: (pin) =>
            readPin(low.levels, entry.ref, pin) === '0' &&
            readPin(edge.levels, entry.ref, pin) === '1',
        }
        nextMachines.set(entry.ref, entry.model.step(current, context))
      }
    }
    const nextState: StateSnapshot = { flops: nextFlops, machines: nextMachines }

    // Phase two: clock high with the new state held fixed. This is what the
    // cycle samples.
    const high = settle('1', nextState)
    if (!high.converged) settled = false
    collectContention(low)
    collectContention(edge)
    collectContention(high)

    finalLevels = high.levels
    samples.push({
      cycle,
      clock: '1',
      nets: nets.map((net, index) => ({
        name: net.name,
        level: high.levels[index] ?? 'Z',
      })),
    })
    state = nextState
  }

  const describePin = (ref: string, pin: string, levels: readonly LogicLevel[]): string => {
    const netIndex = netOfPin.get(pinKey(ref, pin))
    if (netIndex === undefined) return `no net (${readPin(levels, ref, pin)})`
    return `net ${nets[netIndex].name} (${readPin(levels, ref, pin)})`
  }

  // An IC that is not on its rails cannot produce meaningful output levels.
  for (const entry of modeled) {
    const power = entry.model.power
    if (!power) continue
    if (isPowered(entry.ref, power, finalLevels)) continue
    diagnostics.push({
      code: 'unpowered-part',
      message: `${entry.ref} is not powered: VCC pin ${power.vcc} is on ${describePin(
        entry.ref,
        power.vcc,
        finalLevels,
      )}, GND pin ${power.gnd} is on ${describePin(entry.ref, power.gnd, finalLevels)}; its outputs are X`,
      ref: entry.ref,
    })
  }
  for (const entry of clockedParts) {
    const power = entry.model.power
    if (!power) continue
    if (isPowered(entry.ref, power, finalLevels)) continue
    diagnostics.push({
      code: 'unpowered-part',
      message: `${entry.ref} is not powered: VCC pin ${power.vcc} is on ${describePin(
        entry.ref,
        power.vcc,
        finalLevels,
      )}, GND pin ${power.gnd} is on ${describePin(
        entry.ref,
        power.gnd,
        finalLevels,
      )}; its outputs are X`,
      ref: entry.ref,
    })
  }

  // A logic input wired to a net that nothing drives is a wiring mistake. An
  // input that is not wired at all is not a net; design review covers that.
  const reportFloatingPin = (ref: string, pin: string): void => {
    const netIndex = netOfPin.get(pinKey(ref, pin))
    if (netIndex === undefined) return
    if (levelAt(finalLevels, netIndex) !== 'Z') return
    diagnostics.push({
      code: 'floating-input',
      message: `${ref} pin ${pin} is a logic input on net ${nets[netIndex].name}, which floats at Z with no driver`,
      net: nets[netIndex].name,
      ref,
      pin,
    })
  }
  for (const entry of modeled) {
    for (const driver of entry.model.drivers) {
      for (const pin of driverInputs(driver)) reportFloatingPin(entry.ref, pin)
    }
  }
  for (const entry of clockedParts) {
    if (entry.model.kind === 'flipflops') {
      for (const unit of entry.model.units) {
        for (const pin of [unit.clock, unit.data, unit.clear, unit.preset]) {
          reportFloatingPin(entry.ref, pin)
        }
      }
    } else {
      for (const pin of entry.model.inputs) reportFloatingPin(entry.ref, pin)
    }
  }

  // Parts with a logic role but no model are named so the result is not read as
  // complete. The clocked layer never guesses what an NE555 would do.
  for (const entry of unsupported) {
    for (const pin of entry.pins) {
      const netIndex = netOfPin.get(pinKey(entry.part.ref, pin))
      const diagnostic: SimDiagnostic = {
        code: 'unsupported-part',
        message: `${entry.part.ref} pin ${pin} is an output of ${entry.symbol}, which this simulator does not model; its level is not simulated`,
        ref: entry.part.ref,
        pin,
      }
      if (netIndex !== undefined) diagnostic.net = nets[netIndex].name
      diagnostics.push(diagnostic)
    }
  }

  if (!settled) {
    diagnostics.push({
      code: 'oscillation',
      message: `at least one clocked phase did not settle to a fixed point within ${settleIterations} iteration(s); the reported levels come from the last iteration`,
    })
  }

  // The same finding may appear in several phases; report it once.
  const unique = new Map<string, SimDiagnostic>()
  for (const diagnostic of diagnostics) {
    const key = `${diagnostic.code}${PIN_SEPARATOR}${diagnostic.ref ?? ''}${PIN_SEPARATOR}${
      diagnostic.net ?? ''
    }${PIN_SEPARATOR}${diagnostic.pin ?? ''}${PIN_SEPARATOR}${diagnostic.message}`
    if (!unique.has(key)) unique.set(key, diagnostic)
  }
  const sortedDiagnostics = [...unique.values()].sort(
    (a, b) =>
      compareText(a.code, b.code) ||
      compareNatural(a.ref ?? '', b.ref ?? '') ||
      compareNatural(a.net ?? '', b.net ?? '') ||
      compareNatural(a.pin ?? '', b.pin ?? '') ||
      compareText(a.message, b.message),
  )

  return { cycles: samples.length, samples, diagnostics: sortedDiagnostics, settled }
}
