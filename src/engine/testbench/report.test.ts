import { test } from 'node:test'
import assert from 'node:assert/strict'

import type { LogicLevel, SimDiagnostic } from '../sim/index.ts'
import {
  formatTestbench,
  type TestbenchCaseResult,
  type TestbenchExpectation,
  type TestbenchResult,
} from './index.ts'

/** One expectation; `actual` defaults to `expected` so the case passes. */
function expectation(
  net: string,
  expected: LogicLevel,
  actual: LogicLevel | null = expected,
): TestbenchExpectation {
  return { net, expected, actual, ok: actual === expected }
}

interface CaseInput {
  name: string
  ok?: boolean
  expectations?: TestbenchExpectation[]
  diagnostics?: SimDiagnostic[]
}

/** Build one case result; `ok` defaults to "every expectation matched". */
function caseOf(input: CaseInput): TestbenchCaseResult {
  const expectations = input.expectations ?? []
  return {
    name: input.name,
    ok: input.ok ?? expectations.every((entry) => entry.ok),
    expectations,
    diagnostics: input.diagnostics ?? [],
  }
}

/** Build a whole result from its cases, deriving the counters. */
function resultOf(cases: TestbenchCaseResult[]): TestbenchResult {
  const failed = cases.filter((entry) => !entry.ok).length
  return { ok: failed === 0, passed: cases.length - failed, failed, cases }
}

test('an empty testbench gets an explicit sentence', () => {
  assert.equal(formatTestbench(resultOf([])), 'testbench: no cases to run (0 passed, 0 failed)')
})

test('an all-passing result is the summary plus one ok line per case', () => {
  const result = resultOf([
    caseOf({ name: 'low', expectations: [expectation('A', '0')] }),
    caseOf({
      name: 'high',
      expectations: [expectation('A', '1')],
      // A diagnostic on a passing case must not leak into the all-ok report.
      diagnostics: [{ code: 'floating-input', message: 'ST1 pin 1 floats at Z' }],
    }),
  ])
  assert.equal(
    formatTestbench(result),
    ['testbench: 2 passed, 0 failed', 'ok low', 'ok high'].join('\n'),
  )
})

test('a failing case lists every mismatched expectation in order', () => {
  const result = resultOf([
    caseOf({ name: 'good', expectations: [expectation('A', '0')] }),
    caseOf({
      name: 'bad',
      expectations: [expectation('SHORT', '0', 'X'), expectation('A', '1', null)],
    }),
  ])
  assert.equal(
    formatTestbench(result),
    [
      'testbench: 1 passed, 1 failed',
      'failed bad',
      '  SHORT: expected 0, got X',
      '  A: expected 1, got (missing)',
    ].join('\n'),
  )
})

test('a missing net is reported as (missing) instead of a level', () => {
  const result = resultOf([caseOf({ name: 'ghost', expectations: [expectation('GHOST', 'Z', null)] })])
  const text = formatTestbench(result)
  assert.match(text, /GHOST: expected Z, got \(missing\)/)
  assert.doesNotMatch(text, /got X/)
  assert.doesNotMatch(text, /got Z$/m, 'a missing net must not be printed as Z')
})

test('a failing case lists its diagnostics after the expectations', () => {
  const result = resultOf([
    caseOf({
      name: 'short',
      expectations: [expectation('SHORT', '0', 'X')],
      diagnostics: [
        {
          code: 'contention',
          message: 'net SHORT is driven to both 0 and 1 (ST1.1=0, ST2.1=1); its level is X',
        },
      ],
    }),
  ])
  const text = formatTestbench(result)
  assert.equal(
    text,
    [
      'testbench: 0 passed, 1 failed',
      'failed short',
      '  SHORT: expected 0, got X',
      '  [contention] net SHORT is driven to both 0 and 1 (ST1.1=0, ST2.1=1); its level is X',
    ].join('\n'),
  )
})

test('a strict-style failure shows only the diagnostics that caused it', () => {
  const result = resultOf([
    caseOf({
      name: 'short',
      ok: false,
      expectations: [expectation('SHORT', 'X')],
      diagnostics: [{ code: 'contention', message: 'net SHORT is driven to both 0 and 1' }],
    }),
  ])
  assert.equal(
    formatTestbench(result),
    [
      'testbench: 0 passed, 1 failed',
      'failed short',
      '  [contention] net SHORT is driven to both 0 and 1',
    ].join('\n'),
  )
})

test('formatting is deterministic for the same result content', () => {
  const build = (): TestbenchResult =>
    resultOf([
      caseOf({ name: 'good', expectations: [expectation('A', '0')] }),
      caseOf({
        name: 'bad',
        expectations: [expectation('B', '1', '0')],
        diagnostics: [{ code: 'oscillation', message: 'the net levels repeat a vector' }],
      }),
    ])
  assert.equal(formatTestbench(build()), formatTestbench(build()))
})
