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

function readExample(name: string): Promise<string> {
  return readFile(new URL(`../examples/nand/${name}`, import.meta.url), 'utf8')
}

test('the checked-in nand example passes its own testbench', async () => {
  const design = parseDesign(await readExample('design.json'))
  const testbench = parseTestbench(await readExample('testbench.json'))
  const result = runTestbench(design, testbench)
  assert.equal(result.failed, 0)
  assert.equal(result.passed, testbench.cases.length)
  assert.deepEqual(
    result.cases.map((entry) => entry.name),
    testbench.cases.map((entry) => entry.name),
  )
})

test('the checked-in example is canonically serialized', async () => {
  const designText = await readExample('design.json')
  assert.equal(serializeDesign(parseDesign(designText)), designText)
  const testbenchText = await readExample('testbench.json')
  assert.equal(serializeTestbench(parseTestbench(testbenchText)), testbenchText)
})
