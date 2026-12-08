#!/usr/bin/env node
/**
 * Export a design document as the OrCAD-compatible EDIF file Proteus imports.
 *
 *   node scripts/export-edif.js examples/nand/design.json examples/nand/design.edf [DESIGN_NAME]
 *
 * Run `npm run build` first; this script imports from `dist`.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { exportEdif, parseDesign } from '../dist/engine/index.js'

const [designPath, outputPath, nameArg] = process.argv.slice(2)
if (!designPath || !outputPath) {
  console.error('usage: node scripts/export-edif.js <design.json> <out.edf> [DESIGN_NAME]')
  process.exit(2)
}

const design = parseDesign(await readFile(designPath, 'utf8'))
const name = nameArg ?? designPath.replace(/\\/g, '/').split('/').slice(-2, -1)[0]?.toUpperCase() ?? 'PROTEAN'
const edif = exportEdif(design, { name })
await writeFile(outputPath, edif, 'utf8')
process.stdout.write(`wrote ${outputPath} (${edif.length} bytes) for Proteus: File > Import ECAD Files\n`)
