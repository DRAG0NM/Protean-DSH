import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  footprintFor,
  getPackage,
  listPackages,
  PACKAGES,
  packageForSymbol,
} from './index.ts'
import type { PackagePad } from './index.ts'

interface Aabb {
  left: number
  top: number
  right: number
  bottom: number
}

function bounds(pad: PackagePad): Aabb {
  return {
    left: pad.at.x - pad.size.w / 2,
    top: pad.at.y - pad.size.h / 2,
    right: pad.at.x + pad.size.w / 2,
    bottom: pad.at.y + pad.size.h / 2,
  }
}

function overlaps(a: Aabb, b: Aabb): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
}

test('every package has the documented pad count and a title', () => {
  const expected: Record<string, number> = {
    'DIP-8': 8,
    'DIP-14': 14,
    'DIP-16': 16,
    'SOIC-8': 8,
    'SOT-23': 3,
    '0603': 2,
    '0805': 2,
    'THT-2': 2,
    'TO-92': 3,
  }
  assert.deepEqual(Object.keys(PACKAGES).sort(), Object.keys(expected).sort())
  for (const [name, pads] of Object.entries(expected)) {
    const packageDef = getPackage(name)
    assert.equal(packageDef.pads.length, pads, `${name} pad count`)
    assert.ok(packageDef.title.length > 0, `${name} needs a title`)
  }
  const listed = listPackages()
  assert.deepEqual(listed.map((entry) => entry.name), Object.keys(expected).sort())
  assert.deepEqual(
    listed.map((entry) => entry.pads),
    listed.map((entry) => getPackage(entry.name).pads.length),
  )
})

test('pad positions are unique inside every package', () => {
  for (const packageDef of Object.values(PACKAGES)) {
    const keys = new Set(packageDef.pads.map((pad) => `${pad.at.x},${pad.at.y}`))
    assert.equal(keys.size, packageDef.pads.length, `${packageDef.name} has duplicate pad positions`)
  }
})

test('pads inside one package never overlap', () => {
  for (const packageDef of Object.values(PACKAGES)) {
    const boxes = packageDef.pads.map(bounds)
    for (let first = 0; first < boxes.length; first += 1) {
      for (let second = first + 1; second < boxes.length; second += 1) {
        assert.equal(
          overlaps(boxes[first] as Aabb, boxes[second] as Aabb),
          false,
          `${packageDef.name} pads ${first} and ${second} overlap`,
        )
      }
    }
  }
})

test('the package table matches the documented geometry', () => {
  const positions = (name: string) => getPackage(name).pads.map((pad) => pad.at)
  assert.deepEqual(positions('DIP-8'), [
    { x: -15, y: -15 },
    { x: -15, y: -5 },
    { x: -15, y: 5 },
    { x: -15, y: 15 },
    { x: 15, y: -15 },
    { x: 15, y: -5 },
    { x: 15, y: 5 },
    { x: 15, y: 15 },
  ])
  assert.equal(positions('DIP-14').length, 14)
  assert.deepEqual(positions('DIP-14')[0], { x: -15, y: -30 })
  assert.deepEqual(positions('DIP-14')[13], { x: 15, y: 30 })
  assert.equal(positions('DIP-16').length, 16)
  assert.deepEqual(positions('DIP-16')[0], { x: -15, y: -35 })
  assert.deepEqual(positions('DIP-16')[15], { x: 15, y: 35 })

  // SOIC-8 rows start at -8 because 50 mil cannot be centred symmetrically on
  // the 10 mil tick grid.
  assert.deepEqual(positions('SOIC-8'), [
    { x: -12, y: -8 },
    { x: -12, y: -3 },
    { x: -12, y: 2 },
    { x: -12, y: 7 },
    { x: 12, y: -8 },
    { x: 12, y: -3 },
    { x: 12, y: 2 },
    { x: 12, y: 7 },
  ])
  // The long side of a SOIC pad runs outward so the 50 mil rows stay apart.
  assert.deepEqual(getPackage('SOIC-8').pads[0]?.size, { w: 6, h: 2 })

  assert.deepEqual(positions('SOT-23'), [
    { x: -4, y: -3 },
    { x: -4, y: 3 },
    { x: 4, y: 0 },
  ])
  assert.deepEqual(positions('0603'), [
    { x: -3, y: 0 },
    { x: 3, y: 0 },
  ])
  assert.deepEqual(positions('0805'), [
    { x: -4, y: 0 },
    { x: 4, y: 0 },
  ])
  assert.deepEqual(positions('THT-2'), [
    { x: -5, y: 0 },
    { x: 5, y: 0 },
  ])
  assert.deepEqual(positions('TO-92'), [
    { x: -5, y: -3 },
    { x: 0, y: 3 },
    { x: 5, y: -3 },
  ])

  for (const packageDef of Object.values(PACKAGES)) {
    for (const pad of packageDef.pads) {
      assert.equal(pad.layer, 'top')
      assert.equal(pad.shape, 'rect')
      assert.equal(Number.isInteger(pad.at.x) && Number.isInteger(pad.at.y), true)
    }
  }
})

test('DIP pads follow the schematic pin order: left column, then right', () => {
  const pinIds = ['1', '2', '3', '4', '8', '7', '6', '5']
  const footprint = footprintFor('DIP-8', 'U1', { x: 100, y: 200 }, pinIds)
  assert.equal(footprint.ref, 'U1')
  assert.deepEqual(footprint.at, { x: 100, y: 200 })
  assert.deepEqual(footprint.pads.map((pad) => pad.id), pinIds)
  assert.deepEqual(footprint.pads.map((pad) => pad.at), [
    { x: -15, y: -15 },
    { x: -15, y: -5 },
    { x: -15, y: 5 },
    { x: -15, y: 15 },
    { x: 15, y: -15 },
    { x: 15, y: -5 },
    { x: 15, y: 5 },
    { x: 15, y: 15 },
  ])
  assert.equal(footprint.pads[4]?.id, '8')
})

test('footprintFor copies the package geometry for two-pin parts', () => {
  const footprint = footprintFor('0603', 'R1', { x: 10, y: 20 }, ['1', '2'])
  assert.deepEqual(footprint.pads.map((pad) => pad.id), ['1', '2'])
  assert.deepEqual(footprint.pads.map((pad) => pad.at), [
    { x: -3, y: 0 },
    { x: 3, y: 0 },
  ])
  for (const pad of footprint.pads) assert.deepEqual(pad.size, { w: 3, h: 4 })
  // A surface-mount footprint must not gain a hole from the field existing.
  for (const pad of footprint.pads) {
    assert.equal(Object.hasOwn(pad, 'throughHole'), false)
    assert.equal(Object.hasOwn(pad, 'drill'), false)
  }
})

test('through-hole packages declare a legal drill, surface-mount ones do not', () => {
  for (const name of ['DIP-8', 'DIP-14', 'DIP-16', 'THT-2', 'TO-92']) {
    for (const pad of getPackage(name).pads) {
      assert.equal(pad.throughHole, true, `${name} pad must be through hole`)
      assert.equal(pad.drill, 4, `${name} pad must carry the 40 mil drill`)
    }
  }
  // 40 mil is above the default 30 mil minimum, so no library part violates DRC.
  assert.ok((getPackage('DIP-8').pads[0]?.drill ?? 0) > 3)
  for (const name of ['0603', '0805', 'SOIC-8', 'SOT-23']) {
    for (const pad of getPackage(name).pads) {
      assert.equal(Object.hasOwn(pad, 'throughHole'), false, `${name} must stay SMD`)
      assert.equal(Object.hasOwn(pad, 'drill'), false, `${name} must stay SMD`)
    }
  }
})

test('footprintFor copies through-hole fields onto the pads', () => {
  const dip = footprintFor('DIP-8', 'U1', { x: 0, y: 0 }, ['1', '2', '3', '4', '8', '7', '6', '5'])
  for (const pad of dip.pads) {
    assert.equal(pad.throughHole, true)
    assert.equal(pad.drill, 4)
  }
  const tht = footprintFor('THT-2', 'SW1', { x: 0, y: 0 }, ['1', '2'])
  assert.deepEqual(tht.pads.map((pad) => pad.throughHole), [true, true])
  assert.deepEqual(tht.pads.map((pad) => pad.drill), [4, 4])
})

test('a pad count that does not match the pins throws a clear error', () => {
  assert.throws(
    () => footprintFor('DIP-8', 'U1', { x: 0, y: 0 }, ['1', '2']),
    /package DIP-8 has 8 pad\(s\) but part U1 has 2 pin\(s\)/,
  )
})

test('an unknown package throws an error that lists the available names', () => {
  assert.throws(
    () => getPackage('BGA-900'),
    (error: unknown) =>
      error instanceof Error &&
      /unknown package "BGA-900"/.test(error.message) &&
      /DIP-8/.test(error.message) &&
      /0603/.test(error.message),
  )
})

test('symbols map to their default packages, non-parts to null', () => {
  for (const symbol of ['R', 'C', 'L', 'D', 'LED']) {
    assert.equal(packageForSymbol(symbol), '0603', symbol)
  }
  assert.equal(packageForSymbol('SW_PUSH'), 'THT-2')
  assert.equal(packageForSymbol('NE555'), 'DIP-8')
  assert.equal(packageForSymbol('74HC00'), 'DIP-14')
  assert.equal(packageForSymbol('74HC02'), 'DIP-14')
  assert.equal(packageForSymbol('74HC04'), 'DIP-14')
  assert.equal(packageForSymbol('74HC08'), 'DIP-14')
  assert.equal(packageForSymbol('74HC32'), 'DIP-14')
  assert.equal(packageForSymbol('74HC74'), 'DIP-14')
  assert.equal(packageForSymbol('74HC86'), 'DIP-14')
  assert.equal(packageForSymbol('74HC138'), 'DIP-16')
  assert.equal(packageForSymbol('74HC161'), 'DIP-16')
  assert.equal(packageForSymbol('74HC595'), 'DIP-16')
  for (const symbol of ['LOGICSTATE', 'LOGICPROBE', 'PWR_VCC', 'PWR_GND']) {
    assert.equal(packageForSymbol(symbol), null, symbol)
  }
  // Digital gates are simulator primitives for the Proteus bridge; they have
  // model pins rather than a land pattern, so they must not invent a footprint.
  for (const symbol of [
    'NOT',
    'AND_2',
    'OR_2',
    'NAND_2',
    'NOR_2',
    'XOR_2',
    'AND_3',
    'OR_3',
    'NAND_3',
    'NOR_3',
  ]) {
    assert.equal(packageForSymbol(symbol), null, symbol)
  }
  assert.equal(packageForSymbol('nand_2'), null)
  // A one-pin stimulus symbol is not a physical part either.
  assert.equal(packageForSymbol('CLOCK'), null)
  assert.equal(packageForSymbol('clock'), null)
  assert.equal(packageForSymbol('r'), '0603')
  assert.equal(packageForSymbol('led'), '0603')
  assert.equal(packageForSymbol('ne555'), 'DIP-8')
  assert.equal(packageForSymbol('NOT_A_SYMBOL'), null)
})

test('the library and footprint construction are deterministic', () => {
  assert.deepEqual(listPackages(), listPackages())
  const first = footprintFor('DIP-14', 'U1', { x: 2.4, y: -3.6 }, [
    '1', '2', '3', '4', '5', '6', '7', '14', '13', '12', '11', '10', '9', '8',
  ])
  const second = footprintFor('DIP-14', 'U1', { x: 2.4, y: -3.6 }, [
    '1', '2', '3', '4', '5', '6', '7', '14', '13', '12', '11', '10', '9', '8',
  ])
  assert.deepEqual(first, second)
  // Coordinates are normalized onto the integer tick grid.
  assert.deepEqual(first.at, { x: 2, y: -4 })
  assert.deepEqual(first.pads.map((pad) => pad.id)[7], '14')
})
