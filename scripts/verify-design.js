#!/usr/bin/env node
/**
 * Verify a design against a testbench.
 *
 * This is the CI entry point for the "design is data" claim: two files in the
 * repository, one exit code.
 *
 *   node scripts/verify-design.js examples/nand/design.json examples/nand/tests.json
 *
 * Exit codes: 0 all cases passed, 1 a case failed, 2 bad usage or unreadable
 * input. Build first with `npm run build`; this script runs against `dist`.
 */

import { readFile } from 'node:fs/promises'
import {
  formatTestbench,
  parseDesign,
  parseTestbench,
  runTestbench,
} from '../dist/engine/index.js'

const [designPath, testsPath] = process.argv.slice(2)

if (!designPath || !testsPath) {
  process.stderr.write('usage: node scripts/verify-design.js <design.json> <tests.json>\n')
  process.exitCode = 2
} else {
  try {
    const design = parseDesign(await readFile(designPath, 'utf8'))
    const testbench = parseTestbench(await readFile(testsPath, 'utf8'))
    const result = runTestbench(design, testbench)
    process.stdout.write(`${formatTestbench(result)}\n`)
    if (!result.ok) process.exitCode = 1
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 2
  }
}
