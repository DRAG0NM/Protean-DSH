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
import type { GateKind } from './logic.ts'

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

/** One two-input NAND gate inside a package. */
export interface NandDriverModel {
  kind: 'nand'
  /** Pin the gate drives. */
  output: string
  /** The two input pins the gate reads, in evaluation order. */
  inputs: readonly [string, string]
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
export type DriverModel = FixedDriverModel | StimulusDriverModel | NandDriverModel | GateDriverModel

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
    drivers: [
      { kind: 'nand', output: '3', inputs: ['1', '2'] },
      { kind: 'nand', output: '6', inputs: ['4', '5'] },
      { kind: 'nand', output: '8', inputs: ['9', '10'] },
      { kind: 'nand', output: '11', inputs: ['12', '13'] },
    ],
    power: { vcc: '14', gnd: '7' },
  },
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
