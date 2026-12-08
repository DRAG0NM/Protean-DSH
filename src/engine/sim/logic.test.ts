import { test } from 'node:test'
import assert from 'node:assert/strict'

import { and, nand, nor, not, or, resolve, xor, type LogicLevel } from './index.ts'

test('NAND follows the strong-input truth table', () => {
  assert.equal(nand('0', '0'), '1')
  assert.equal(nand('0', '1'), '1')
  assert.equal(nand('1', '0'), '1')
  assert.equal(nand('1', '1'), '0')
})

test('NAND keeps Z and X out of the strong values', () => {
  // A single 0 wins over anything.
  assert.equal(nand('0', 'Z'), '1')
  assert.equal(nand('0', 'X'), '1')
  // Two 1s are needed for 0; an undecided input leaves X.
  assert.equal(nand('1', 'Z'), 'X')
  assert.equal(nand('1', 'X'), 'X')
  assert.equal(nand('Z', 'Z'), 'X')
  assert.equal(nand('X', 'X'), 'X')
  assert.equal(nand('Z', 'X'), 'X')
})

test('not inverts and treats Z and X as unknown', () => {
  assert.equal(not('0'), '1')
  assert.equal(not('1'), '0')
  assert.equal(not('X'), 'X')
  assert.equal(not('Z'), 'X')
})

test('resolve distinguishes an undriven net from an unknown-driven one', () => {
  assert.deepEqual(resolve([]), { level: 'Z', contention: false })
  assert.deepEqual(resolve(['Z']), { level: 'Z', contention: false })
  assert.deepEqual(resolve(['Z', 'Z']), { level: 'Z', contention: false })
  assert.deepEqual(resolve(['X']), { level: 'X', contention: false })
  assert.deepEqual(resolve(['0', 'X']), { level: '0', contention: false })
  assert.deepEqual(resolve(['1', 'X']), { level: '1', contention: false })
  assert.deepEqual(resolve(['0', '0']), { level: '0', contention: false })
  assert.deepEqual(resolve(['1', '1']), { level: '1', contention: false })
})

test('resolve reports contention only for a real 0/1 short', () => {
  assert.deepEqual(resolve(['0', '1']), { level: 'X', contention: true })
  assert.deepEqual(resolve(['1', '0', 'X']), { level: 'X', contention: true })
})

test('every LogicLevel is handled by nand without throwing', () => {
  const levels: LogicLevel[] = ['0', '1', 'X', 'Z']
  for (const a of levels) {
    for (const b of levels) {
      const result = nand(a, b)
      assert.ok(['0', '1', 'X'].includes(result))
    }
  }
})

test('and, or, nor and xor follow four-valued semantics', () => {
  assert.equal(and('0', 'Z'), '0')
  assert.equal(and('1', 'Z'), 'X')
  assert.equal(and('1', '1'), '1')

  assert.equal(or('1', 'Z'), '1')
  assert.equal(or('0', 'Z'), 'X')
  assert.equal(or('0', '0'), '0')

  assert.equal(nor('1', 'Z'), '0')
  assert.equal(nor('0', 'Z'), 'X')
  assert.equal(nor('0', '0'), '1')

  assert.equal(xor('0', '0'), '0')
  assert.equal(xor('0', '1'), '1')
  assert.equal(xor('1', '0'), '1')
  assert.equal(xor('1', '1'), '0')
  assert.equal(xor('1', 'Z'), 'X')
  assert.equal(xor('0', 'X'), 'X')
})
