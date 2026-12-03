#!/usr/bin/env node
/**
 * Verify the checked-in Proteus interchange file against the engine.
 *
 * The Proteus importer is a closed GUI program, so CI cannot run it. What CI
 * can check is everything this project is responsible for: the `.edf` beside an
 * example must be exactly what the engine writes today, and the document must
 * be structurally the OrCAD 9.2 dialect Proteus accepts — balanced forms, one
 * design form, a design library last, a symbol inside each part's interface.
 *
 *   node scripts/verify-edif.js examples/nand/design.json examples/nand/design.edf
 *
 * Run `npm run build` first; this script imports from `dist`.
 */

import { readFile } from 'node:fs/promises'
import { exportEdif, exportProteusAdi, parseDesign } from '../dist/engine/index.js'

const [designPath, edifPath] = process.argv.slice(2)
if (!designPath || !edifPath) {
  console.error('usage: node scripts/verify-edif.js <design.json> <design.edf>')
  process.exit(2)
}

const design = parseDesign(await readFile(designPath, 'utf8'))
const actual = await readFile(edifPath, 'utf8')
const expected = exportEdif(design, { name: designNameOf(edifPath) })

/** The example name written into the document is the file's directory name. */
function designNameOf(path) {
  const parts = path.replace(/\\/g, '/').split('/')
  const directory = parts[parts.length - 2] ?? 'PROTEAN'
  return directory.toUpperCase()
}

const problems = []
if (actual !== expected) {
  problems.push('the checked-in .edf is not what the engine writes; run npm run examples')
}

// Balanced forms, no stray parenthesis or newline inside a string.
let depth = 0
let inString = false
for (const char of actual) {
  if (inString) {
    if (char === '\n') problems.push('a newline appears inside a quoted string')
    if (char === '"') inString = false
    continue
  }
  if (char === '"') inString = true
  else if (char === '(') depth += 1
  else if (char === ')') {
    depth -= 1
    if (depth < 0) problems.push('a closing parenthesis appears before its opener')
  }
}
if (depth !== 0) problems.push(`${depth} form(s) are left unclosed`)
if (inString) problems.push('a string is left unterminated')

const required = [
  ['the EDIF version', '(EDIFVersion 2 0 0)'],
  ['a design form', '(design (rename '],
  ['a design library named like the design', '(library (rename '],
  ['a symbol view inside the interface', '(interface'],
  ['the symbol block', '(symbol'],
]
for (const [label, needle] of required) {
  if (!actual.includes(needle)) problems.push(`${label} is missing`)
}

const designAt = actual.indexOf('(design (rename ')
const lastLibraryAt = actual.lastIndexOf('(library (rename ')
if (designAt < 0 || lastLibraryAt < 0 || designAt < lastLibraryAt) {
  problems.push('the design form must come after every library')
}

// The ADI sidecar carries the simulator model assignment Proteus applies after
// the import; it must be current too, or an example would simulate with the XML
// from one revision and the models of another.
const adiPath = edifPath.replace(/design\.edf$/, 'design.adi')
try {
  const actualAdi = await readFile(adiPath, 'utf8')
  const expectedAdi = exportProteusAdi(design)
  if (actualAdi !== expectedAdi) {
    problems.push(`${adiPath} is not what the engine writes; run npm run examples`)
  }
} catch (error) {
  if (error && error.code === 'ENOENT') {
    problems.push(`${adiPath} is missing; run npm run examples`)
  } else {
    problems.push(`could not read ${adiPath}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`not ok  ${problem}`)
  process.exit(1)
}
process.stdout.write(`ok ${edifPath} (${actual.length} bytes, matches the engine)\n`)
