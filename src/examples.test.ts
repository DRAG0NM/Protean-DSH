import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import {
  parseDesign,
  parseTestbench,
  runTestbench,
  serializeDesign,
  serializeTestbench,
} from './engine/index.ts'

const EXAMPLES = ['nand', 'toggle', 'majority', 'half-adder', 'counter', 'decoder'] as const

function readExample(example: string, file: string): Promise<string> {
  return readFile(new URL(`../examples/${example}/${file}`, import.meta.url), 'utf8')
}

for (const example of EXAMPLES) {
  test(`the checked-in ${example} example passes its own testbench`, async () => {
    const design = parseDesign(await readExample(example, 'design.json'))
    const testbench = parseTestbench(await readExample(example, 'testbench.json'))
    const result = runTestbench(design, testbench)
    assert.equal(result.failed, 0)
    assert.equal(result.passed, testbench.cases.length)
    assert.deepEqual(
      result.cases.map((entry) => entry.name),
      testbench.cases.map((entry) => entry.name),
    )
  })

  test(`the checked-in ${example} example is canonically serialized`, async () => {
    const designText = await readExample(example, 'design.json')
    assert.equal(serializeDesign(parseDesign(designText)), designText)
    const testbenchText = await readExample(example, 'testbench.json')
    assert.equal(serializeTestbench(parseTestbench(testbenchText)), testbenchText)
  })
}

test('the toggle example really carries a clocked case', async () => {
  const testbench = parseTestbench(await readExample('toggle', 'testbench.json'))
  assert.ok(
    testbench.cases.some((entry) => entry.cycles !== undefined),
    'the clocked example must exercise the clocked path',
  )
})

test('the half-adder example covers the whole truth table', async () => {
  const testbench = parseTestbench(await readExample('half-adder', 'testbench.json'))
  assert.equal(testbench.cases.length, 4)
  for (const entry of testbench.cases) {
    assert.equal(entry.cycles, undefined, 'a half adder has no clock')
    assert.deepEqual(Object.keys(entry.states ?? {}), ['ST1', 'ST2'])
    assert.deepEqual(Object.keys(entry.expect), ['C', 'S'])
  }
})

test('the counter example walks four rising edges on one shared supply pair', async () => {
  const testbench = parseTestbench(await readExample('counter', 'testbench.json'))
  // The combinational supply case proves the single VCC/GND rail pair reaches
  // both packages; the clocked cases follow the four-edge count sequence.
  assert.deepEqual(
    testbench.cases.map((entry) => entry.cycles),
    [undefined, 1, 2, 3, 4],
  )
  const rails = testbench.cases[0]
  assert.deepEqual(rails?.expect, { GND: '0', VCC: '1' })
  for (const entry of testbench.cases.filter((candidate) => candidate.cycles !== undefined)) {
    assert.deepEqual(Object.keys(entry.expect), ['Q0', 'Q1'])
  }
})

test('the decoder example covers the 3-8 truth table and every disable path', async () => {
  const testbench = parseTestbench(await readExample('decoder', 'testbench.json'))
  assert.equal(testbench.cases.length, 11)
  const addressed = testbench.cases.slice(0, 8)
  addressed.forEach((entry, address) => {
    assert.equal(entry.cycles, undefined, 'the decoder is combinational')
    assert.deepEqual(
      Object.entries(entry.expect)
        .filter(([, level]) => level === '0')
        .map(([net]) => net),
      [`Y${address}`],
      `address ${address} must select exactly its own output`,
    )
  })
  for (const entry of testbench.cases.slice(8)) {
    assert.deepEqual(
      Object.values(entry.expect),
      Array.from({ length: 8 }, () => '1'),
      `${entry.name} must drive every output high`,
    )
  }
})
