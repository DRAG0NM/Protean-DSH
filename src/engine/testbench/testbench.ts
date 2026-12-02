/**
 * Versionable testbenches: expected net levels stored as data.
 *
 * A testbench is a small JSON document: a format version plus a list of named
 * cases, each carrying optional stimulus overrides and a map from net name to
 * expected level. Because it is data, it can live next to the design in a
 * repository, be diffed like the schematic and re-run in CI.
 *
 * This module is the engine half of that idea: {@link parseTestbench} validates
 * untrusted input, {@link serializeTestbench} canonicalizes it to stable bytes
 * and {@link runTestbench} evaluates it with the headless simulator. Tool
 * handlers and CI scripts are thin wrappers around these three functions.
 *
 * @module protean/engine/testbench/testbench
 */

import type { Design } from '../design.ts'
import {
  simulate,
  simulateClocked,
  type LogicLevel,
  type SimDiagnostic,
} from '../sim/index.ts'
import { DesignError, compareNatural } from '../util.ts'

/** Format version written into every testbench document. */
export const TESTBENCH_VERSION = 1

/** Upper bound on `cycles` for a clocked case; mirrors the clocked simulator. */
export const MAX_CLOCKED_CYCLES = 1000

/** One case: a stimulus setup and the net levels it should produce. */
export interface TestbenchCase {
  /** Case name, unique within one testbench. */
  name: string
  /** Overrides the level of a `LOGICSTATE` part, keyed by reference designator. */
  states?: Record<string, '0' | '1'>
  /**
   * When present, the case is clocked: step this many clock cycles and compare
   * against the levels sampled after the last rising edge. When absent the case
   * is combinational and compares against a single settled state.
   */
  cycles?: number
  /** Net name to expected level. */
  expect: Record<string, LogicLevel>
}

/** A versioned list of cases: the serializable form of a testbench. */
export interface Testbench {
  version: number
  cases: TestbenchCase[]
}

/** Comparison of one expectation against the simulation result. */
export interface TestbenchExpectation {
  net: string
  expected: LogicLevel
  /** Level the design settled at, or `null` when the design has no such net. */
  actual: LogicLevel | null
  ok: boolean
}

/** Result of one case. */
export interface TestbenchCaseResult {
  name: string
  ok: boolean
  expectations: TestbenchExpectation[]
  diagnostics: SimDiagnostic[]
}

/** Result of running a whole testbench. */
export interface TestbenchResult {
  ok: boolean
  passed: number
  failed: number
  cases: TestbenchCaseResult[]
}

/** Options accepted by {@link runTestbench}. */
export interface TestbenchOptions {
  /** When true, any simulation diagnostic fails the case. Defaults to false. */
  strict?: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLogicLevel(value: unknown): value is LogicLevel {
  return value === '0' || value === '1' || value === 'X' || value === 'Z'
}

function isStrongLevel(value: unknown): value is '0' | '1' {
  return value === '0' || value === '1'
}

/**
 * Copy a level map with keys in natural order.
 *
 * Canonical key order is what makes serialization byte-stable, so it is applied
 * on the way in (parse) and on the way out (serialize).
 */
function sortLevels<Value extends string>(
  levels: Readonly<Record<string, Value>>,
): Record<string, Value> {
  const entries = Object.entries(levels).sort(([left], [right]) => compareNatural(left, right))
  return Object.fromEntries(entries)
}

/** Parse and validate one case, or throw a {@link DesignError} with its path. */
function parseCase(value: unknown, index: number, seenNames: Set<string>): TestbenchCase {
  const path = `cases[${index}]`
  if (!isRecord(value)) {
    throw new DesignError('case must be an object', { path })
  }

  const name = value.name
  if (typeof name !== 'string' || name.length === 0) {
    throw new DesignError('name must be a non-empty string', { path: `${path}.name` })
  }
  if (seenNames.has(name)) {
    throw new DesignError(`duplicate case name ${JSON.stringify(name)}`, { path: `${path}.name` })
  }
  seenNames.add(name)

  const expected = value.expect
  if (!isRecord(expected)) {
    throw new DesignError('expect must be an object', { path: `${path}.expect` })
  }
  const expectations = Object.entries(expected)
  if (expectations.length === 0) {
    throw new DesignError('expect must list at least one net', { path: `${path}.expect` })
  }
  for (const [net, level] of expectations) {
    if (!isLogicLevel(level)) {
      throw new DesignError(
        `expected level must be 0, 1, X or Z, got ${JSON.stringify(level)}`,
        { path: `${path}.expect.${net}` },
      )
    }
  }

  let states: Record<string, '0' | '1'> | undefined
  if (value.states !== undefined) {
    if (!isRecord(value.states)) {
      throw new DesignError('states must be an object', { path: `${path}.states` })
    }
    for (const [ref, level] of Object.entries(value.states)) {
      if (!isStrongLevel(level)) {
        throw new DesignError(`state must be 0 or 1, got ${JSON.stringify(level)}`, {
          path: `${path}.states.${ref}`,
        })
      }
    }
    states = sortLevels(value.states as Record<string, '0' | '1'>)
  }

  const testCase: TestbenchCase = {
    name,
    expect: sortLevels(expected as Record<string, LogicLevel>),
  }
  if (states !== undefined) testCase.states = states

  if (value.cycles !== undefined) {
    const cycles = value.cycles
    if (
      typeof cycles !== 'number' ||
      !Number.isInteger(cycles) ||
      cycles < 1 ||
      cycles > MAX_CLOCKED_CYCLES
    ) {
      throw new DesignError(`cycles must be an integer between 1 and ${MAX_CLOCKED_CYCLES}`, {
        path: `${path}.cycles`,
      })
    }
    testCase.cycles = cycles
  }
  return testCase
}

/** Validate an arbitrary value and return its canonical in-memory form. */
function normalizeTestbench(value: unknown): Testbench {
  if (!isRecord(value)) {
    throw new DesignError('testbench must be an object')
  }
  if (value.version !== TESTBENCH_VERSION) {
    throw new DesignError(
      `expected version ${TESTBENCH_VERSION}, got ${JSON.stringify(value.version)}`,
      { path: 'version' },
    )
  }
  if (!Array.isArray(value.cases)) {
    throw new DesignError('cases must be an array', { path: 'cases' })
  }
  const seenNames = new Set<string>()
  const cases = value.cases.map((entry, index) => parseCase(entry, index, seenNames))
  return { version: TESTBENCH_VERSION, cases }
}

/**
 * Parse a testbench from JSON text or a plain object.
 *
 * Validation is structural: the version, the case list, the uniqueness of case
 * names, the expectation maps and the stimulus levels are all checked and every
 * error is reported as a {@link DesignError} whose message carries the JSON
 * path (`cases[0].expect.OUT`) plus a `path` field for callers that want it
 * structured. The returned snapshot has canonical key order, so two documents
 * with the same content compare equal.
 */
export function parseTestbench(input: string | object): Testbench {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch (error) {
      throw new DesignError(`testbench is not valid JSON: ${(error as Error).message}`)
    }
  }
  return normalizeTestbench(value)
}

/**
 * Serialize a testbench to canonical JSON.
 *
 * The output uses two-space indentation, ends with a newline, keeps the case
 * order and sorts every `states` and `expect` key naturally. Those rules make
 * the bytes a pure function of the testbench content, which is what lets a
 * design repository diff testbenches meaningfully.
 */
export function serializeTestbench(testbench: Testbench): string {
  // Stimuli are written before expectations, so a case reads as "set these
  // inputs, then check these nets". `cycles` sits between them for the same
  // reason: it is part of the setup, not part of the assertion.
  const cases = testbench.cases.map((entry) => {
    const body: Record<string, unknown> = { name: entry.name }
    if (entry.states !== undefined) body.states = sortLevels(entry.states)
    if (entry.cycles !== undefined) body.cycles = entry.cycles
    body.expect = sortLevels(entry.expect)
    return body
  })
  return `${JSON.stringify({ version: testbench.version, cases }, null, 2)}\n`
}

/** Index the simulated nets by name. */
function levelsByNet(nets: readonly { name: string; level: LogicLevel }[]): Map<string, LogicLevel> {
  const levels = new Map<string, LogicLevel>()
  for (const net of nets) {
    // Two disconnected islands may legally share a label. The simulator lists
    // nets in a deterministic order, so the first match is well defined.
    if (!levels.has(net.name)) levels.set(net.name, net.level)
  }
  return levels
}

/**
 * Evaluate every case against `design` and report pass/fail plus the detail.
 *
 * Each case simulates the design once with its own `states`. A net that the
 * design does not have yields `actual: null` and fails: a missing net is not
 * reported as an `X` level, because "the expectation refers to a net that does
 * not exist" and "the net settled at an unknown level" are different bugs.
 *
 * With `strict: true`, a case also fails when the simulator produced any
 * diagnostic. `expectations` is filled the same way either way, so a caller can
 * see both the level comparisons and the diagnostic that taints them.
 *
 * Results are plain JSON and deterministic: cases keep the input order and
 * expectations follow natural net-name order. An empty testbench succeeds.
 */
export function runTestbench(
  design: Design,
  testbench: Testbench,
  options: TestbenchOptions = {},
): TestbenchResult {
  const strict = options.strict === true
  const cases: TestbenchCaseResult[] = []
  let passed = 0
  let failed = 0

  for (const testCase of testbench.cases) {
    let nets: readonly { name: string; level: LogicLevel }[]
    let diagnostics: SimDiagnostic[]
    if (testCase.cycles === undefined) {
      const simulation = simulate(design, { states: testCase.states })
      nets = simulation.nets
      diagnostics = simulation.diagnostics
    } else {
      const simulation = simulateClocked(design, {
        cycles: testCase.cycles,
        states: testCase.states,
      })
      const last = simulation.samples[simulation.samples.length - 1]
      nets = last?.nets ?? []
      diagnostics = simulation.diagnostics
    }
    const levels = levelsByNet(nets)
    const expectations: TestbenchExpectation[] = Object.keys(testCase.expect)
      .sort(compareNatural)
      .map((net) => {
        const expected = testCase.expect[net]
        const actual = levels.get(net) ?? null
        return { net, expected, actual, ok: actual === expected }
      })
    const matches = expectations.every((entry) => entry.ok)
    const diagnosed = strict ? diagnostics.length > 0 : false
    const ok = matches && !diagnosed
    if (ok) passed += 1
    else failed += 1
    cases.push({ name: testCase.name, ok, expectations, diagnostics })
  }

  return { ok: failed === 0, passed, failed, cases }
}
