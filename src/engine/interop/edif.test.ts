import { test } from 'node:test'
import assert from 'node:assert/strict'

import { addLabel, addPart, addWire, createDesign } from '../index.ts'
import { edifIdentifier, edifString, exportEdif } from './edif.ts'

function oneResistor() {
  return addPart(createDesign(), { symbol: 'R', at: { x: 300, y: 200 }, ref: 'R1', value: '10k' }).design
}

test('EDIF identifiers keep names that OrCAD escapes', () => {
  assert.equal(edifIdentifier('R'), 'R')
  assert.equal(edifIdentifier('LOGICPROBE'), 'LOGICPROBE')
  // A leading digit is not a legal EDIF identifier character, so it gets the
  // same `&` prefix OrCAD uses for cells like `&1N4148`.
  assert.equal(edifIdentifier('74HC00'), '&74HC00')
  assert.equal(edifIdentifier('+5V'), '&_43_5V')
  assert.equal(edifIdentifier('-IN'), '&_45_IN')
  assert.equal(edifIdentifier('PWR VCC'), 'PWR_32_VCC')
})

test('EDIF string literals escape the delimiter and percent', () => {
  assert.equal(edifString('10k'), '"10k"')
  assert.equal(edifString('a"b'), '"a%34%b"')
  assert.equal(edifString('100%'), '"100%37%"')
  // A newline would break the quoted token; the writer folds it to a space.
  assert.equal(edifString('two\nlines'), '"two lines"')
})

test('the export is deterministic and balanced', () => {
  const design = oneResistor()
  const first = exportEdif(design)
  const second = exportEdif(design)
  assert.equal(first, second)
  assert.ok(first.endsWith('\n'))

  let depth = 0
  let inString = false
  for (const char of first) {
    if (inString) {
      if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    assert.ok(depth >= 0, 'a closing parenthesis appeared before its opening one')
  }
  assert.equal(depth, 0)
  assert.equal(inString, false)
})

test('the document names the design and writes the design library last', () => {
  const text = exportEdif(oneResistor(), { name: 'HOMEWORK1' })
  assert.ok(text.startsWith('(EDIF'))
  assert.ok(text.includes('(rename HOMEWORK1 "HOMEWORK1")'))
  const partLibrary = text.indexOf('(library (rename PROTEAN_LIB "PROTEAN_LIB")')
  const capsymLibrary = text.indexOf('(library (rename CAPSYM "CAPSYM")')
  const designLibrary = text.indexOf('(library (rename HOMEWORK1 "HOMEWORK1")')
  assert.ok(partLibrary >= 0 && capsymLibrary > partLibrary && designLibrary > capsymLibrary)
})

test('a part becomes a symbol cell, an instance and a net reference', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'LOGICSTATE', at: { x: 300, y: 300 }, ref: 'ST1', value: '0' }).design
  design = addPart(design, { symbol: 'LOGICPROBE', at: { x: 500, y: 300 }, ref: 'PR1' }).design
  design = addWire(design, { x: 300, y: 300 }, { x: 500, y: 300 }).design
  const text = exportEdif(design, { name: 'PROBE_TEST' })

  assert.ok(text.includes('(cell (rename LOGICPROBE "LOGICPROBE")'))
  assert.ok(text.includes('(cell (rename LOGICSTATE "LOGICSTATE")'))
  assert.ok(text.includes('(instance (rename I1 "I1")'))
  assert.ok(text.includes('(instance (rename I2 "I2")'))
  assert.ok(text.includes('(designator (stringDisplay "PR1"'))
  assert.ok(text.includes('(designator (stringDisplay "ST1"'))
  // One net, with both pins joined and one wire figure.
  const netBlocks = text.match(/\(net \(rename /g) ?? []
  assert.equal(netBlocks.length, 1)
  assert.ok(text.includes('(portRef &1 (instanceRef I1))'))
  assert.ok(text.includes('(portRef &1 (instanceRef I2))'))
  assert.ok(text.includes('(figure WIRE'))
})

test('net names come from labels and are escaped as identifiers', () => {
  let design = addPart(createDesign(), { symbol: 'R', at: { x: 200, y: 200 }, ref: 'R1', value: '1k' }).design
  design = addLabel(design, 'OUT_PUT', { x: 200, y: 200 })
  const text = exportEdif(design)
  assert.ok(text.includes('(net (rename OUT_PUT "OUT_PUT")'))
})

test('power flags become a design port and a page-level power symbol', () => {
  // A resistor across the rails gives both flags a real net to name.
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 300, y: 250 }, ref: 'R1', value: '1k' }).design
  design = addPart(design, { symbol: 'PWR_VCC', at: { x: 300, y: 230 }, ref: '#PWR1' }).design
  design = addPart(design, { symbol: 'PWR_GND', at: { x: 300, y: 270 }, ref: '#PWR2' }).design
  const text = exportEdif(design, { name: 'RAILS' })

  // The design view declares the global nets as ports.
  assert.ok(text.includes('(port (rename VCC "VCC")'))
  assert.ok(text.includes('(property (rename SUPPLYTYPE "SUPPLYTYPE") (string "power")'))
  assert.ok(text.includes('(property (rename SUPPLYTYPE "SUPPLYTYPE") (string "generalGround")'))
  // The page places each flag through a CAPSYM graphic and a bare portRef.
  assert.ok(text.includes('(portImplementation VCC'))
  assert.ok(text.includes('(portImplementation GND'))
  assert.ok(text.includes('(cellRef VCC_BAR (libraryRef CAPSYM))'))
  assert.ok(text.includes('(cellRef GND_SIGNAL (libraryRef CAPSYM))'))
  assert.ok(text.includes('(portRef VCC)'))
  assert.ok(text.includes('(portRef GND)'))
  // Power flags are not placed as ordinary parts.
  assert.ok(!text.includes('(instance (rename I1 "I1") (viewRef NORMAL (cellRef PWR_VCC'))
})

test('a rotated part carries an OrCAD transform orientation', () => {
  let design = createDesign()
  design = addPart(design, { symbol: 'R', at: { x: 300, y: 200 }, ref: 'R1', rotation: 90 }).design
  const text = exportEdif(design)
  assert.ok(text.includes('(transform (orientation R90) (origin (pt 30000 -20000)))'))
})

test('exporting does not mutate the design', () => {
  const design = oneResistor()
  const before = JSON.stringify(design)
  exportEdif(design)
  assert.equal(JSON.stringify(design), before)
})
