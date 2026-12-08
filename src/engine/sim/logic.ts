/**
 * Four-value logic primitives used by the headless simulator.
 *
 * Two of the four levels are easy to confuse, so they are kept semantically
 * distinct everywhere:
 *
 * - `Z` means *nothing drives the net*: a floating input or an undriven wire.
 * - `X` means *something drives the net, but the value is unknown*: a
 *   conflict between `0` and `1`, or a gate whose inputs do not decide it.
 *
 * A gate fed only by `Z` therefore produces `X`, not `Z`: it is powered and
 * driving, it simply cannot know what it is driving.
 *
 * @module protean/engine/sim/logic
 */

/** One of the four levels a net can carry. */
export type LogicLevel = '0' | '1' | 'X' | 'Z'

/** Result of collecting every driver on a net. */
export interface ResolvedLevel {
  level: LogicLevel
  /** True when strong `0` and strong `1` drivers meet on the same net. */
  contention: boolean
}

/**
 * Two-input NAND over four values: any `0` input forces `1`, two `1` inputs
 * force `0`, and every other combination is unknown (`X`). A `Z` input cannot
 * decide the gate on its own.
 */
export function nand(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === '0' || b === '0') return '1'
  if (a === '1' && b === '1') return '0'
  return 'X'
}

/** Inverter built from a NAND with both inputs joined. */
export function not(a: LogicLevel): LogicLevel {
  return nand(a, a)
}

/** Two-input AND over four values: any `0` forces `0`, two `1`s force `1`, else `X`. */
export function and(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === '0' || b === '0') return '0'
  if (a === '1' && b === '1') return '1'
  return 'X'
}

/** Two-input OR over four values: any `1` forces `1`, two `0`s force `0`, else `X`. */
export function or(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === '1' || b === '1') return '1'
  if (a === '0' && b === '0') return '0'
  return 'X'
}

/** Two-input NOR over four values: any `1` forces `0`, two `0`s force `1`, else `X`. */
export function nor(a: LogicLevel, b: LogicLevel): LogicLevel {
  if (a === '1' || b === '1') return '0'
  if (a === '0' && b === '0') return '1'
  return 'X'
}

/** Two-input XOR over four values: requires both inputs to be settled `0`/`1`, else `X`. */
export function xor(a: LogicLevel, b: LogicLevel): LogicLevel {
  if ((a === '0' || a === '1') && (b === '0' || b === '1')) {
    return a !== b ? '1' : '0'
  }
  return 'X'
}

/** Gate kinds the primitive library models. */
export type GateKind = 'and' | 'or' | 'nand' | 'nor' | 'xor' | 'not'

/**
 * Evaluate a multi-input gate over four values.
 *
 * The rules are the obvious ones extended honestly: a controlling value (`0`
 * for AND/NAND, `1` for OR/NOR) decides the output no matter what the other
 * inputs are; a combination no input can decide is `X`, never `Z`, because the
 * gate is powered and driving. XOR is only decidable when every input is a
 * known level.
 */
export function evaluateGate(kind: GateKind, inputs: readonly LogicLevel[]): LogicLevel {
  if (kind === 'not') return inputs.length > 0 ? not(inputs[0] as LogicLevel) : 'X'
  const known = inputs.every((level) => level === '0' || level === '1')
  const anyZero = inputs.some((level) => level === '0')
  const anyOne = inputs.some((level) => level === '1')
  switch (kind) {
    case 'and':
      if (anyZero) return '0'
      return known ? '1' : 'X'
    case 'nand':
      if (anyZero) return '1'
      return known ? '0' : 'X'
    case 'or':
      if (anyOne) return '1'
      return known ? '0' : 'X'
    case 'nor':
      if (anyOne) return '0'
      return known ? '1' : 'X'
    case 'xor': {
      if (!known) return 'X'
      const ones = inputs.filter((level) => level === '1').length
      return ones % 2 === 1 ? '1' : '0'
    }
    default:
      return 'X'
  }
}

/**
 * Collect the drivers attached to one net.
 *
 * Only strong `0`/`1` drivers decide the level. Two different strong values
 * short the net to `X` and are reported as contention; an `X` driver without a
 * strong one leaves the net `X`; no drivers (or only `Z` drivers) leave it `Z`.
 */
export function resolve(levels: LogicLevel[]): ResolvedLevel {
  let strongZero = false
  let strongOne = false
  let unknown = false
  for (const level of levels) {
    if (level === '1') strongOne = true
    else if (level === '0') strongZero = true
    else if (level === 'X') unknown = true
  }
  if (strongZero && strongOne) return { level: 'X', contention: true }
  if (strongOne) return { level: '1', contention: false }
  if (strongZero) return { level: '0', contention: false }
  if (unknown) return { level: 'X', contention: false }
  return { level: 'Z', contention: false }
}
