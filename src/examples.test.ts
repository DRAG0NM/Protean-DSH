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

const EXAMPLES = ['nand', 'toggle', 'majority'] as const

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
