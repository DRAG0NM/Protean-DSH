/**
 * Driver models: the bridge between the symbol library and the four-value
 * simulator.
 *
 * A model is static data. It says which pins of a symbol drive a net and how
 * the driven level is derived, so adding a device is a table entry instead of a
 * change to the evaluation loop.
 *
 * Symbols absent from {@link PART_MODELS} drive nothing. Most are deliberately
 * not logic at all; `NE555` is a special case: it has outputs, but its internal
 * behaviour is not modelled, so its output pins are listed in
 * {@link UNSUPPORTED_OUTPUTS} for an advisory diagnostic.
 *
 * @module protean/engine/sim/models
 */

import type { DesignPart } from '../design.ts'
import { getSymbol } from '../symbols.ts'
import { and, evaluateGate, nand, nor, not, or, xor, type GateKind, type LogicLevel } from './logic.ts'

/** The only values a permanent driver can force onto a net. */
export type StrongLevel = '0' | '1'

/** A level that does not depend on the rest of the network. */
export interface FixedDriverModel {
  kind: 'fixed'
  /** Pin that carries the level. */
  output: string
  level: StrongLevel
}

/** A logic stimulus whose level comes from the part, not from the wiring. */
export interface StimulusDriverModel {
  kind: 'stimulus'
  /** Pin that carries the level. */
  output: string
}

/** One single-input inverter gate inside a package. */
export interface UnaryGateDriverModel {
  kind: 'not'
  /** Pin the gate drives. */
  output: string
  /** Input pin the gate reads. */
  input: string
}

/** Combinational two-input logic gate operations. */
export type BinaryGateKind = 'nand' | 'and' | 'or' | 'xor' | 'nor'

/** One two-input gate inside a package. */
export interface BinaryGateDriverModel {
  kind: BinaryGateKind
  /** Pin the gate drives. */
  output: string
  /** The two input pins the gate reads, in evaluation order. */
  inputs: readonly [string, string]
}

/** Backwards-compatible alias for two-input gate models. */
export type NandDriverModel = BinaryGateDriverModel

/**
 * A combinational output with a custom evaluator. Use it when the function is
 * wider than two inputs or is not one of the primitive gates: a decoder, an
 * adder or any other fixed truth table.
 */
export interface FunctionDriverModel {
  kind: 'function'
  /** Pin the model drives. */
  output: string
  /** Every input pin the evaluator reads, in the order it receives them. */
  inputs: readonly string[]
  /** Pure four-value evaluator. It must not read anything but its arguments. */
  evaluate: (inputs: readonly LogicLevel[]) => LogicLevel
}

/** A primitive gate whose output is a four-valued function of its inputs. */
export interface GateDriverModel {
  kind: 'gate'
  /** Which gate this is. */
  gate: GateKind
  /** Pin the gate drives. */
  output: string
  /** Input pins, in a deterministic order. */
  inputs: readonly string[]
}

/** How one output pin of a symbol gets its level. */
export type DriverModel =
  | FixedDriverModel
  | StimulusDriverModel
  | UnaryGateDriverModel
  | BinaryGateDriverModel
  | FunctionDriverModel
  | GateDriverModel

/** Supply pins an IC needs before its outputs mean anything. */
export interface PowerModel {
  vcc: string
  gnd: string
}

/** Everything the simulator knows about one symbol. */
export interface PartModel {
  /** Canonical symbol name. */
  symbol: string
  /** Every pin the symbol drives, in a deterministic order. */
  drivers: readonly DriverModel[]
  /** Supply pins, when the device needs power to evaluate. */
  power?: PowerModel
}

/**
 * The driver table.
 *
 * Only the symbols listed here participate in the fixed-point evaluation. The
 * rest of the library (`R`, `C`, `L`, `D`, `LED`, `SW_PUSH`, `LOGICPROBE` and
 * `NE555`) does not drive a logic net; passives and switches are not modelled
 * because the simulator reasons about nets, not currents.
 */
function quadTwoInputDrivers(kind: BinaryGateKind): BinaryGateDriverModel[] {
  return [
    { kind, output: '3', inputs: ['1', '2'] },
    { kind, output: '6', inputs: ['4', '5'] },
    { kind, output: '8', inputs: ['9', '10'] },
    { kind, output: '11', inputs: ['12', '13'] },
  ]
}

const DIP14_POWER: PowerModel = { vcc: '14', gnd: '7' }
const DIP16_POWER: PowerModel = { vcc: '16', gnd: '8' }

/** Pins of the 74HC138 decoder, in the order the evaluator reads them. */
const DECODER_INPUTS = ['1', '2', '3', '4', '5', '6'] as const

/** Output pin order of the 74HC138: ~Y0, ~Y1, ... ~Y7. */
const DECODER_OUTPUTS = ['15', '14', '13', '12', '11', '10', '9', '7'] as const

/** True for the two strong levels a decoder can act on. */
function isStrong(level: LogicLevel): level is '0' | '1' {
  return level === '0' || level === '1'
}

/**
 * One output of a 74HC138: active-low, enabled only by G1=1, ~G2A=~G2B=0.
 *
 * The four-value rules: a definitively disabled decoder drives every output
 * high; a definitively enabled decoder decodes a fully known A/B/C address and
 * drives the selected output low; anything in between (an unknown enable or an
 * unknown address) cannot be predicted and drives X.
 */
function decoderOutput(index: number): (inputs: readonly LogicLevel[]) => LogicLevel {
  return (inputs) => {
    const [a, b, c, g2a, g2b, g1] = inputs as [
      LogicLevel,
      LogicLevel,
      LogicLevel,
      LogicLevel,
      LogicLevel,
      LogicLevel,
    ]
    // A definite disable wins even while an address bit is unknown.
    if (g1 === '0' || g2a === '1' || g2b === '1') return '1'
    if (g1 !== '1' || g2a !== '0' || g2b !== '0') return 'X'
    if (!isStrong(a) || !isStrong(b) || !isStrong(c)) return 'X'
    const selected = (a === '1' ? 1 : 0) | (b === '1' ? 2 : 0) | (c === '1' ? 4 : 0)
    return index === selected ? '0' : '1'
  }
}

const DECODER_DRIVERS: FunctionDriverModel[] = DECODER_OUTPUTS.map((output, index) => ({
  kind: 'function',
  output,
  inputs: DECODER_INPUTS,
  evaluate: decoderOutput(index),
}))

export const PART_MODELS: Readonly<Record<string, PartModel>> = {
  PWR_VCC: {
    symbol: 'PWR_VCC',
    drivers: [{ kind: 'fixed', output: '1', level: '1' }],
  },
  PWR_GND: {
    symbol: 'PWR_GND',
    drivers: [{ kind: 'fixed', output: '1', level: '0' }],
  },
  LOGICSTATE: {
    symbol: 'LOGICSTATE',
    drivers: [{ kind: 'stimulus', output: '1' }],
  },
  NOT: {
    symbol: 'NOT',
    drivers: [{ kind: 'gate', gate: 'not', output: 'Q', inputs: ['D'] }],
  },
  AND_2: {
    symbol: 'AND_2',
    drivers: [{ kind: 'gate', gate: 'and', output: 'Q', inputs: ['D0', 'D1'] }],
  },
  OR_2: {
    symbol: 'OR_2',
    drivers: [{ kind: 'gate', gate: 'or', output: 'Q', inputs: ['D0', 'D1'] }],
  },
  NAND_2: {
    symbol: 'NAND_2',
    drivers: [{ kind: 'gate', gate: 'nand', output: 'Q', inputs: ['D0', 'D1'] }],
  },
  NOR_2: {
    symbol: 'NOR_2',
    drivers: [{ kind: 'gate', gate: 'nor', output: 'Q', inputs: ['D0', 'D1'] }],
  },
  XOR_2: {
    symbol: 'XOR_2',
    drivers: [{ kind: 'gate', gate: 'xor', output: 'Q', inputs: ['D0', 'D1'] }],
  },
  AND_3: {
    symbol: 'AND_3',
    drivers: [{ kind: 'gate', gate: 'and', output: 'Q', inputs: ['D0', 'D1', 'D2'] }],
  },
  OR_3: {
    symbol: 'OR_3',
    drivers: [{ kind: 'gate', gate: 'or', output: 'Q', inputs: ['D0', 'D1', 'D2'] }],
  },
  NAND_3: {
    symbol: 'NAND_3',
    drivers: [{ kind: 'gate', gate: 'nand', output: 'Q', inputs: ['D0', 'D1', 'D2'] }],
  },
  NOR_3: {
    symbol: 'NOR_3',
    drivers: [{ kind: 'gate', gate: 'nor', output: 'Q', inputs: ['D0', 'D1', 'D2'] }],
  },
  '74HC00': {
    symbol: '74HC00',
    drivers: quadTwoInputDrivers('nand'),
    power: DIP14_POWER,
  },
  '74HC02': {
    symbol: '74HC02',
    drivers: [
      { kind: 'nor', output: '1', inputs: ['2', '3'] },
      { kind: 'nor', output: '4', inputs: ['5', '6'] },
      { kind: 'nor', output: '10', inputs: ['8', '9'] },
      { kind: 'nor', output: '13', inputs: ['11', '12'] },
    ],
    power: DIP14_POWER,
  },
  '74HC04': {
    symbol: '74HC04',
    drivers: [
      { kind: 'not', output: '2', input: '1' },
      { kind: 'not', output: '4', input: '3' },
      { kind: 'not', output: '6', input: '5' },
      { kind: 'not', output: '8', input: '9' },
      { kind: 'not', output: '10', input: '11' },
      { kind: 'not', output: '12', input: '13' },
    ],
    power: DIP14_POWER,
  },
  '74HC08': {
    symbol: '74HC08',
    drivers: quadTwoInputDrivers('and'),
    power: DIP14_POWER,
  },
  '74HC32': {
    symbol: '74HC32',
    drivers: quadTwoInputDrivers('or'),
    power: DIP14_POWER,
  },
  '74HC86': {
    symbol: '74HC86',
    drivers: quadTwoInputDrivers('xor'),
    power: DIP14_POWER,
  },
  '74HC138': {
    symbol: '74HC138',
    drivers: DECODER_DRIVERS,
    power: DIP16_POWER,
  },
}

/**
 * One clocked storage unit of a sequential package, addressed by pin
 * designator. A dual package has two of these.
 */
export interface SequentialUnitModel {
  /** Clock input pin. */
  clock: string
  /** Data input pin. */
  data: string
  /** Asynchronous clear pin, active low. */
  clear: string
  /** Asynchronous preset pin, active low. */
  preset: string
  /** Latched output pin. */
  q: string
  /** Inverted latched output pin. */
  qn: string
}

/** A sequential package built from independent edge-triggered flip-flops. */
export interface FlipFlopPartModel {
  kind: 'flipflops'
  /** Canonical symbol name. */
  symbol: string
  /** Every storage unit inside the package, in a deterministic order. */
  units: readonly SequentialUnitModel[]
  /** Supply pins, when the device needs power to latch. */
  power?: PowerModel
}

/** Levels a state machine reads while deciding one clock cycle. */
export interface StateMachineContext {
  /** Level of a pin in the settled clock-low phase, before this cycle's edge. */
  low(pin: string): LogicLevel
  /** Level of a pin in the clock-high phase with the old state still held. */
  high(pin: string): LogicLevel
  /** True when the pin was low before the edge and high after it. */
  rising(pin: string): boolean
}

/**
 * Plain, JSON-safe state of a sequential machine.
 *
 * Keeping state as levels rather than numbers lets an unknown input propagate
 * honestly: a counter holding an unknown bit reports an unknown count instead
 * of pretending it saw a value.
 */
export type MachineState = Readonly<Record<string, LogicLevel>>

/** Anything the sequential models can be: flip-flop units or a state machine. */
export type SequentialPartModel = FlipFlopPartModel | StateMachinePartModel

/** A sequential package described by an arbitrary synchronous state machine. */
export interface StateMachinePartModel {
  kind: 'machine'
  /** Canonical symbol name. */
  symbol: string
  /** Supply pins, when the device needs power to produce meaningful levels. */
  power?: PowerModel
  /** State of a freshly powered part, before any cycle. */
  initial: MachineState
  /** Every input pin, for floating-input diagnostics. */
  inputs: readonly string[]
  /** Every pin this model drives, in a deterministic order. */
  outputs: readonly string[]
  /** Advance the state at the end of one clock cycle. */
  step(state: MachineState, context: StateMachineContext): MachineState
  /** Output levels for one settled phase of a cycle. */
  evaluate(
    state: MachineState,
    readPin: (pin: string) => LogicLevel,
    powered: boolean,
    realtimeAsync?: boolean,
  ): Record<string, LogicLevel>
}

/** Classify an active-low control: a floating input is deasserted. */
function activeLow(level: LogicLevel): 'active' | 'inactive' | 'unknown' {
  if (level === '0') return 'active'
  if (level === '1' || level === 'Z') return 'inactive'
  return 'unknown'
}

/** A data input latches its strong level, and X for anything undecided. */
function latched(level: LogicLevel): LogicLevel {
  return isStrong(level) ? level : 'X'
}

function stateFromLevels(keys: readonly string[], levels: readonly LogicLevel[]): MachineState {
  const state: Record<string, LogicLevel> = {}
  keys.forEach((key, index) => {
    state[key] = levels[index] ?? 'X'
  })
  return state
}

function levelsFromState(state: MachineState, keys: readonly string[]): LogicLevel[] {
  return keys.map((key) => state[key] ?? 'X')
}

// ---------------------------------------------------------------------------
// 74HC161: 4-bit synchronous binary counter
// ---------------------------------------------------------------------------

const COUNTER_KEYS = ['q0', 'q1', 'q2', 'q3'] as const
const COUNTER_INPUTS = ['1', '2', '3', '4', '5', '6', '7', '10', '9'] as const
const COUNTER_OUTPUTS = ['15', '14', '13', '12', '11'] as const

function counterState(bits: readonly LogicLevel[]): MachineState {
  return stateFromLevels(COUNTER_KEYS, bits)
}

function unknownCount(): MachineState {
  return counterState(['X', 'X', 'X', 'X'])
}

/** The count bits after masking the asynchronous clear input. */
function visibleCount(state: MachineState, clear: LogicLevel): LogicLevel[] {
  if (clear === '0') return ['0', '0', '0', '0']
  if (clear === 'X') return ['X', 'X', 'X', 'X']
  return levelsFromState(state, COUNTER_KEYS)
}

function incrementCount(state: MachineState): MachineState {
  const bits = levelsFromState(state, COUNTER_KEYS)
  if (!bits.every(isStrong)) return unknownCount()
  const value = bits.reduce<number>((sum, bit, index) => sum + (bit === '1' ? 1 << index : 0), 0)
  const next = (value + 1) % 16
  return counterState([0, 1, 2, 3].map((index) => ((next >> index) & 1 ? '1' : '0')))
}

/** Ripple-carry output: high at count 15 only while ENT enables the carry. */
function rippleCarry(bits: readonly LogicLevel[], ent: LogicLevel): LogicLevel {
  if (ent === '0') return '0'
  if (!bits.every(isStrong)) return 'X'
  if (!bits.every((bit) => bit === '1')) return '0'
  return ent === '1' ? '1' : 'X'
}

const COUNTER_161: StateMachinePartModel = {
  kind: 'machine',
  symbol: '74HC161',
  power: DIP16_POWER,
  initial: counterState(['0', '0', '0', '0']),
  inputs: COUNTER_INPUTS,
  outputs: COUNTER_OUTPUTS,
  step(state, context) {
    const clear = activeLow(context.low('1'))
    if (clear === 'active') return counterState(['0', '0', '0', '0'])
    if (clear === 'unknown') return unknownCount()
    if (!context.rising('2')) return state

    const load = activeLow(context.low('9'))
    if (load === 'active') {
      return counterState([
        latched(context.low('3')),
        latched(context.low('4')),
        latched(context.low('5')),
        latched(context.low('6')),
      ])
    }
    if (load === 'unknown') return unknownCount()

    const enp = context.low('7')
    const ent = context.low('10')
    if (enp === '1' && ent === '1') return incrementCount(state)
    if (enp === '0' || ent === '0') return state
    // An undecided enable could have counted or held, so the count is unknown.
    return unknownCount()
  },
  evaluate(state, readPin, powered, realtimeAsync = true) {
    if (!powered) {
      return {
        '15': 'X',
        '14': 'X',
        '13': 'X',
        '12': 'X',
        '11': 'X',
      }
    }
    const bits = realtimeAsync
      ? visibleCount(state, readPin('1'))
      : levelsFromState(state, COUNTER_KEYS)
    return {
      '15': rippleCarry(bits, readPin('10')),
      '14': bits[0] ?? 'X',
      '13': bits[1] ?? 'X',
      '12': bits[2] ?? 'X',
      '11': bits[3] ?? 'X',
    }
  },
}

// ---------------------------------------------------------------------------
// 74HC595: 8-bit serial-in, parallel-out shift register with output latch
// ---------------------------------------------------------------------------

// shift[0] is the first stage (feeds QA); shift[7] is QH, which also drives QH'.
const SHIFT_KEYS = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'] as const
const LATCH_KEYS = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7'] as const
const SHIFT_INPUTS = ['14', '13', '12', '11', '10'] as const
const SHIFT_OUTPUTS = ['1', '2', '3', '4', '5', '6', '7', '15', '9'] as const

/** Output pin of each latch bit, in QA..QH order. */
const SHIFT_PARALLEL_PINS = ['15', '1', '2', '3', '4', '5', '6', '7'] as const

function shiftState(shift: readonly LogicLevel[], latch: readonly LogicLevel[]): MachineState {
  return {
    ...stateFromLevels(SHIFT_KEYS, shift),
    ...stateFromLevels(LATCH_KEYS, latch),
  }
}

function shiftRegisterState(state: MachineState): LogicLevel[] {
  return levelsFromState(state, SHIFT_KEYS)
}

function outputLatchState(state: MachineState): LogicLevel[] {
  return levelsFromState(state, LATCH_KEYS)
}

const SHIFT_REGISTER_595: StateMachinePartModel = {
  kind: 'machine',
  symbol: '74HC595',
  power: DIP16_POWER,
  initial: shiftState(
    ['0', '0', '0', '0', '0', '0', '0', '0'],
    ['0', '0', '0', '0', '0', '0', '0', '0'],
  ),
  inputs: SHIFT_INPUTS,
  outputs: SHIFT_OUTPUTS,
  step(state, context) {
    const clear = activeLow(context.low('10'))
    let shift = shiftRegisterState(state)
    if (clear === 'active') {
      shift = ['0', '0', '0', '0', '0', '0', '0', '0']
    } else if (clear === 'unknown') {
      shift = ['X', 'X', 'X', 'X', 'X', 'X', 'X', 'X']
    } else if (context.rising('11')) {
      // SER enters the first stage; every later stage takes its predecessor.
      shift = [latched(context.low('14')), ...shift.slice(0, 7)]
    }

    let latch = outputLatchState(state)
    // ~SRCLR clears only the shift stages; it does not block RCLK from
    // latching the already-cleared stages into the output register.
    if (context.rising('12')) latch = [...shift]
    return shiftState(shift, latch)
  },
  evaluate(state, readPin, powered, realtimeAsync = true) {
    if (!powered) {
      return {
        '15': 'X',
        '1': 'X',
        '2': 'X',
        '3': 'X',
        '4': 'X',
        '5': 'X',
        '6': 'X',
        '7': 'X',
        '9': 'X',
      }
    }
    const oe = readPin('13')
    // ~OE high releases the outputs; an unknown or floating ~OE cannot say
    // whether the outputs are driven or floating, so they read X.
    const release: LogicLevel = oe === '1' ? 'Z' : oe === '0' ? '0' : 'X'
    const latch = outputLatchState(state)
    const outputs: Record<string, LogicLevel> = {}
    SHIFT_PARALLEL_PINS.forEach((pin, index) => {
      outputs[pin] = release === '0' ? (latch[index] ?? '0') : release
    })
    // QH' is the shift register's last stage and ignores ~OE.
    const clear = readPin('10')
    outputs['9'] = !realtimeAsync
      ? (state['s7'] ?? '0')
      : clear === '0'
        ? '0'
        : clear === 'X'
          ? 'X'
          : (state['s7'] ?? '0')
    return outputs
  },
}

/**
 * The sequential model table.
 *
 * A symbol listed here is evaluated cycle by cycle instead of combinationally:
 * independent flip-flop packages list their units, while a device with shared
 * state (a counter, a shift register) supplies a state machine. Adding another
 * edge-triggered package is a table entry, not a change to the evaluation loop.
 */
export const SEQUENTIAL_MODELS: Readonly<Record<string, SequentialPartModel>> = {
  '74HC74': {
    kind: 'flipflops',
    symbol: '74HC74',
    units: [
      { clock: '3', data: '2', clear: '1', preset: '4', q: '5', qn: '6' },
      { clock: '11', data: '12', clear: '13', preset: '10', q: '9', qn: '8' },
    ],
    power: DIP14_POWER,
  },
  '74HC161': COUNTER_161,
  '74HC595': SHIFT_REGISTER_595,
}

/** The sequential model for a symbol, or `undefined` when it is not clocked. */
export function sequentialModelForSymbol(symbol: string): SequentialPartModel | undefined {
  return SEQUENTIAL_MODELS[canonicalSymbol(symbol)]
}

/**
 * Output pins of parts that have a logic role the simulator does not model.
 *
 * Reported as `unsupported-part` rather than silently treated as floating, so
 * an agent knows which part of the result is not simulated.
 */
export const UNSUPPORTED_OUTPUTS: Readonly<Record<string, readonly string[]>> = {
  'NE555': ['3', '7'],
}

/** Symbols documented as carrying no logic model at all. */
export const NON_LOGIC_SYMBOLS: readonly string[] = [
  'R',
  'C',
  'L',
  'D',
  'LED',
  'SW_PUSH',
  'LOGICPROBE',
  'NE555',
]

/**
 * Canonicalize a symbol name the same way the design document does, falling
 * back to the raw name when the library does not know it.
 */
function canonicalSymbol(name: string): string {
  try {
    return getSymbol(name).name
  } catch {
    return String(name ?? '')
  }
}

/** The model for a symbol, or `undefined` when the symbol drives nothing. */
export function modelForSymbol(symbol: string): PartModel | undefined {
  return PART_MODELS[canonicalSymbol(symbol)]
}

/** Known-but-unmodelled output pins of a symbol, when there are any. */
export function unsupportedOutputsFor(symbol: string): readonly string[] | undefined {
  return UNSUPPORTED_OUTPUTS[canonicalSymbol(symbol)]
}

/**
 * Normalize one stimulus level. The interface only allows `'0'` and `'1'`, but
 * tool callers reach this code with JSON, so numbers and padded strings are
 * accepted too. Anything else is ignored rather than guessed at.
 */
export function normalizeStimulusLevel(value: unknown): StrongLevel | undefined {
  if (typeof value === 'number') {
    if (value === 0) return '0'
    if (value === 1) return '1'
    return undefined
  }
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (text === '0') return '0'
  if (text === '1') return '1'
  return undefined
}

const BINARY_GATES: Record<BinaryGateKind, (a: LogicLevel, b: LogicLevel) => LogicLevel> = {
  nand,
  and,
  or,
  xor,
  nor,
}

/** Input pins a driver reads; empty for fixed rails and stimuli. */
export function driverInputs(driver: DriverModel): readonly string[] {
  if (driver.kind === 'fixed' || driver.kind === 'stimulus') return []
  if (driver.kind === 'not') return [driver.input]
  if (driver.kind === 'function') return driver.inputs
  return driver.inputs
}

/** Compute the output level of a combinational driver model. */
export function evaluateDriver(
  driver: DriverModel,
  part: DesignPart,
  readPin: (pin: string) => LogicLevel,
  powered: boolean,
  states?: Readonly<Record<string, unknown>>,
): LogicLevel {
  if (driver.kind === 'fixed') return driver.level
  if (driver.kind === 'stimulus') return stimulusLevel(part, states)
  if (!powered) return 'X'
  if (driver.kind === 'not') return not(readPin(driver.input))
  if (driver.kind === 'function') return driver.evaluate(driver.inputs.map(readPin))
  if (driver.kind === 'gate') return evaluateGate(driver.gate, driver.inputs.map(readPin))
  return BINARY_GATES[driver.kind](readPin(driver.inputs[0]), readPin(driver.inputs[1]))
}

/**
 * Level a `LOGICSTATE` part forces onto its net.
 *
 * Precedence: an explicit `states[ref]` override, then the part's
 * `properties.logic`, then the default `'0'`.
 */
export function stimulusLevel(
  part: DesignPart,
  states?: Readonly<Record<string, unknown>>,
): StrongLevel {
  const override = normalizeStimulusLevel(states?.[part.ref])
  if (override !== undefined) return override
  const property = normalizeStimulusLevel(part.properties?.['logic'])
  if (property !== undefined) return property
  return '0'
}
