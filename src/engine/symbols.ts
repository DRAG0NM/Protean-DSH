/**
 * Built-in symbol library.
 *
 * A symbol describes a part's pins and body in the part's own frame, using the
 * same tick coordinates as the sheet. It carries no supplier data: a design
 * references a symbol by name and may add free-form `properties`, so the same
 * document can later be bound to a real device library without changing shape.
 *
 * A pin's `kind` is what the electrical rules check reasons about: it is a
 * claim about the pin's role in the schematic, not about the silicon.
 *
 * @module protean/engine/symbols
 */

import type { Point } from './geometry.ts'

/** Electrical role of a pin, as far as the schematic is concerned. */
export type PinKind = 'input' | 'output' | 'bidir' | 'passive' | 'power' | 'open'

/** Which edge of the body a pin leaves from, used when drawing. */
export type PinSide = 'left' | 'right' | 'top' | 'bottom'

export interface SymbolPin {
  /** Pin designator printed on the symbol, e.g. `1` or `OUT`. */
  id: string
  /** Human readable pin name. */
  name: string
  kind: PinKind
  /** Connection point in symbol space. */
  at: Point
  side: PinSide
}

export interface SymbolBody {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface SymbolDefinition {
  /** Library key used by a design part. */
  name: string
  title: string
  /** Reference designator prefix, e.g. `R`. */
  prefix: string
  pins: SymbolPin[]
  body: SymbolBody
  /** How far the pin line runs inward from the connection point. */
  pinLength: number
  /** Power flags are symbols, not parts to buy. */
  excludeFromBom?: boolean
  /** Net name a power flag forces onto its net. */
  power?: string
}

interface PinSpec {
  id: string | number
  name?: string
  kind?: PinKind
  x: number
  y: number
  side: PinSide
}

interface DipPin {
  id: string | number
  name?: string
  kind?: PinKind
}

interface DipSpec {
  name: string
  title: string
  prefix: string
  /** Pins ordered top to bottom. */
  left: DipPin[]
  /** Pins ordered top to bottom. */
  right: DipPin[]
}

interface TwoTerminalSpec {
  name: string
  title: string
  prefix: string
  halfHeight: number
  halfWidth: number
  pinNames?: [string, string]
}

interface PowerFlagSpec {
  name: string
  title: string
  net: string
  side: 'top' | 'bottom'
}

const DEFAULT_PIN_LENGTH = 100
const DIP_BODY_WIDTH = 200
const DIP_PIN_PITCH = 100

function pin(spec: PinSpec): SymbolPin {
  return {
    id: String(spec.id),
    name: spec.name ?? String(spec.id),
    kind: spec.kind ?? 'passive',
    at: { x: spec.x, y: spec.y },
    side: spec.side,
  }
}

/** Build a dual-in-line style integrated circuit symbol. */
function dip(spec: DipSpec): SymbolDefinition {
  const rows = Math.max(spec.left.length, spec.right.length)
  const top = -((rows - 1) / 2) * DIP_PIN_PITCH
  const halfWidth = DIP_BODY_WIDTH / 2
  const reach = halfWidth + DEFAULT_PIN_LENGTH
  const bodyTop = top - DIP_PIN_PITCH / 2 - 50
  const bodyBottom = top + (rows - 1) * DIP_PIN_PITCH + DIP_PIN_PITCH / 2 + 50

  const pins: SymbolPin[] = []
  spec.left.forEach((entry, index) => {
    pins.push(
      pin({
        id: entry.id,
        name: entry.name,
        kind: entry.kind,
        x: -reach,
        y: top + index * DIP_PIN_PITCH,
        side: 'left',
      }),
    )
  })
  spec.right.forEach((entry, index) => {
    pins.push(
      pin({
        id: entry.id,
        name: entry.name,
        kind: entry.kind,
        x: reach,
        y: top + index * DIP_PIN_PITCH,
        side: 'right',
      }),
    )
  })

  return {
    name: spec.name,
    title: spec.title,
    prefix: spec.prefix,
    pins,
    body: { x1: -halfWidth, y1: bodyTop, x2: halfWidth, y2: bodyBottom },
    pinLength: DEFAULT_PIN_LENGTH,
  }
}

/** Build a standard DIP-14 quad 2-input logic gate symbol (74HC00/08/32/86 layout). */
function quadTwoInput(name: string, title: string): SymbolDefinition {
  return dip({
    name,
    title,
    prefix: 'U',
    left: [
      { id: 1, name: '1A', kind: 'input' },
      { id: 2, name: '1B', kind: 'input' },
      { id: 3, name: '1Y', kind: 'output' },
      { id: 4, name: '2A', kind: 'input' },
      { id: 5, name: '2B', kind: 'input' },
      { id: 6, name: '2Y', kind: 'output' },
      { id: 7, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 14, name: 'VCC', kind: 'power' },
      { id: 13, name: '4B', kind: 'input' },
      { id: 12, name: '4A', kind: 'input' },
      { id: 11, name: '4Y', kind: 'output' },
      { id: 10, name: '3B', kind: 'input' },
      { id: 9, name: '3A', kind: 'input' },
      { id: 8, name: '3Y', kind: 'output' },
    ],
  })
}

/** Two-terminal passive drawn vertically: pin 1 on top, pin 2 below. */
function twoTerminal(spec: TwoTerminalSpec): SymbolDefinition {
  const names = spec.pinNames ?? ['1', '2']
  return {
    name: spec.name,
    title: spec.title,
    prefix: spec.prefix,
    pins: [
      pin({ id: '1', name: names[0], kind: 'passive', x: 0, y: -spec.halfHeight, side: 'top' }),
      pin({ id: '2', name: names[1], kind: 'passive', x: 0, y: spec.halfHeight, side: 'bottom' }),
    ],
    body: {
      x1: -spec.halfWidth,
      y1: -spec.halfHeight,
      x2: spec.halfWidth,
      y2: spec.halfHeight,
    },
    pinLength: 0,
  }
}

/** A supply or ground flag: a single power pin that names its net. */
function powerFlag(spec: PowerFlagSpec): SymbolDefinition {
  const direction = spec.side === 'top' ? -1 : 1
  return {
    name: spec.name,
    title: spec.title,
    prefix: '#PWR',
    pins: [pin({ id: '1', name: spec.net, kind: 'power', x: 0, y: 0, side: spec.side })],
    body: { x1: -20, y1: Math.min(0, direction * 60), x2: 20, y2: Math.max(0, direction * 60) },
    pinLength: 0,
    excludeFromBom: true,
    power: spec.net,
  }
}

interface GateSpec {
  name: string
  title: string
  /** Input pin names, top to bottom. */
  inputs: string[]
}

/**
 * A logic gate drawn with the pin names Proteus gives its simulator
 * primitives: inputs `D0`…`Dn` on the left, output `Q` on the right. Those
 * names are what makes an imported part line up with the built-in digital
 * model rather than looking like an anonymous block.
 */
function gate(spec: GateSpec): SymbolDefinition {
  const rows = spec.inputs.length
  const top = -((rows - 1) >> 1) * DIP_PIN_PITCH
  const halfWidth = 60
  const reach = halfWidth + DEFAULT_PIN_LENGTH
  const pins: SymbolPin[] = spec.inputs.map((name, index) =>
    pin({
      id: name,
      name,
      kind: 'input',
      x: -reach,
      y: top + index * DIP_PIN_PITCH,
      side: 'left',
    }),
  )
  pins.push(pin({ id: 'Q', name: 'Q', kind: 'output', x: reach, y: top + ((rows - 1) / 2) * DIP_PIN_PITCH, side: 'right' }))
  return {
    name: spec.name,
    title: spec.title,
    prefix: 'U',
    pins,
    body: {
      x1: -halfWidth,
      y1: top - DIP_PIN_PITCH,
      x2: halfWidth,
      y2: top + (rows - 1) * DIP_PIN_PITCH + DIP_PIN_PITCH,
    },
    pinLength: DEFAULT_PIN_LENGTH,
  }
}

const DEFINITIONS: Record<string, SymbolDefinition> = {
  R: twoTerminal({ name: 'R', title: 'Resistor', prefix: 'R', halfHeight: 20, halfWidth: 8 }),
  C: twoTerminal({ name: 'C', title: 'Capacitor', prefix: 'C', halfHeight: 20, halfWidth: 12 }),
  L: twoTerminal({ name: 'L', title: 'Inductor', prefix: 'L', halfHeight: 20, halfWidth: 10 }),
  D: twoTerminal({
    name: 'D',
    title: 'Diode',
    prefix: 'D',
    halfHeight: 20,
    halfWidth: 10,
    pinNames: ['A', 'K'],
  }),
  LED: twoTerminal({
    name: 'LED',
    title: 'Light emitting diode',
    prefix: 'D',
    halfHeight: 20,
    halfWidth: 10,
    pinNames: ['A', 'K'],
  }),
  SW_PUSH: twoTerminal({
    name: 'SW_PUSH',
    title: 'Push button',
    prefix: 'SW',
    halfHeight: 20,
    halfWidth: 14,
  }),
  // Digital gates named and pinned the way Proteus models its simulator
  // primitives, so an exported sheet can be linked to those models.
  NOT: gate({ name: 'NOT', title: 'Digital inverter', inputs: ['D'] }),
  AND_2: gate({ name: 'AND_2', title: 'Two-input AND gate', inputs: ['D0', 'D1'] }),
  OR_2: gate({ name: 'OR_2', title: 'Two-input OR gate', inputs: ['D0', 'D1'] }),
  NAND_2: gate({ name: 'NAND_2', title: 'Two-input NAND gate', inputs: ['D0', 'D1'] }),
  NOR_2: gate({ name: 'NOR_2', title: 'Two-input NOR gate', inputs: ['D0', 'D1'] }),
  XOR_2: gate({ name: 'XOR_2', title: 'Two-input XOR gate', inputs: ['D0', 'D1'] }),
  AND_3: gate({ name: 'AND_3', title: 'Three-input AND gate', inputs: ['D0', 'D1', 'D2'] }),
  OR_3: gate({ name: 'OR_3', title: 'Three-input OR gate', inputs: ['D0', 'D1', 'D2'] }),
  NAND_3: gate({ name: 'NAND_3', title: 'Three-input NAND gate', inputs: ['D0', 'D1', 'D2'] }),
  NOR_3: gate({ name: 'NOR_3', title: 'Three-input NOR gate', inputs: ['D0', 'D1', 'D2'] }),
  LOGICSTATE: {
    name: 'LOGICSTATE',
    title: 'Logic state stimulus',
    prefix: 'ST',
    pins: [pin({ id: '1', name: 'OUT', kind: 'output', x: 0, y: 0, side: 'bottom' })],
    body: { x1: -60, y1: -90, x2: 60, y2: -20 },
    pinLength: 0,
  },
  LOGICPROBE: {
    name: 'LOGICPROBE',
    title: 'Logic probe',
    prefix: 'PR',
    pins: [pin({ id: '1', name: 'IN', kind: 'input', x: 0, y: 0, side: 'bottom' })],
    body: { x1: -60, y1: -90, x2: 60, y2: -20 },
    pinLength: 0,
  },
  CLOCK: {
    name: 'CLOCK',
    title: 'Clock stimulus',
    prefix: 'CK',
    pins: [pin({ id: '1', name: 'OUT', kind: 'output', x: 0, y: 0, side: 'bottom' })],
    body: { x1: -60, y1: -90, x2: 60, y2: -20 },
    pinLength: 0,
  },
  '74HC74': dip({
    name: '74HC74',
    title: 'Dual D flip-flop',
    prefix: 'U',
    left: [
      { id: 1, name: '1CLR', kind: 'input' },
      { id: 2, name: '1D', kind: 'input' },
      { id: 3, name: '1CLK', kind: 'input' },
      { id: 4, name: '1PRE', kind: 'input' },
      { id: 5, name: '1Q', kind: 'output' },
      { id: 6, name: '1QN', kind: 'output' },
      { id: 7, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 14, name: 'VCC', kind: 'power' },
      { id: 13, name: '2CLR', kind: 'input' },
      { id: 12, name: '2D', kind: 'input' },
      { id: 11, name: '2CLK', kind: 'input' },
      { id: 10, name: '2PRE', kind: 'input' },
      { id: 9, name: '2Q', kind: 'output' },
      { id: 8, name: '2QN', kind: 'output' },
    ],
  }),
  NE555: dip({
    name: 'NE555',
    title: 'Timer IC',
    prefix: 'U',
    left: [
      { id: 1, name: 'GND', kind: 'power' },
      { id: 2, name: 'TRIG', kind: 'input' },
      { id: 3, name: 'OUT', kind: 'output' },
      { id: 4, name: 'RESET', kind: 'input' },
    ],
    right: [
      { id: 8, name: 'VCC', kind: 'power' },
      { id: 7, name: 'DIS', kind: 'output' },
      { id: 6, name: 'THR', kind: 'input' },
      { id: 5, name: 'CTRL', kind: 'input' },
    ],
  }),
  '74HC00': quadTwoInput('74HC00', 'Quad 2-input NAND'),
  '74HC02': dip({
    name: '74HC02',
    title: 'Quad 2-input NOR',
    prefix: 'U',
    left: [
      { id: 1, name: '1Y', kind: 'output' },
      { id: 2, name: '1A', kind: 'input' },
      { id: 3, name: '1B', kind: 'input' },
      { id: 4, name: '2Y', kind: 'output' },
      { id: 5, name: '2A', kind: 'input' },
      { id: 6, name: '2B', kind: 'input' },
      { id: 7, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 14, name: 'VCC', kind: 'power' },
      { id: 13, name: '4Y', kind: 'output' },
      { id: 12, name: '4B', kind: 'input' },
      { id: 11, name: '4A', kind: 'input' },
      { id: 10, name: '3Y', kind: 'output' },
      { id: 9, name: '3B', kind: 'input' },
      { id: 8, name: '3A', kind: 'input' },
    ],
  }),
  '74HC04': dip({
    name: '74HC04',
    title: 'Hex inverter',
    prefix: 'U',
    left: [
      { id: 1, name: '1A', kind: 'input' },
      { id: 2, name: '1Y', kind: 'output' },
      { id: 3, name: '2A', kind: 'input' },
      { id: 4, name: '2Y', kind: 'output' },
      { id: 5, name: '3A', kind: 'input' },
      { id: 6, name: '3Y', kind: 'output' },
      { id: 7, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 14, name: 'VCC', kind: 'power' },
      { id: 13, name: '6A', kind: 'input' },
      { id: 12, name: '6Y', kind: 'output' },
      { id: 11, name: '5A', kind: 'input' },
      { id: 10, name: '5Y', kind: 'output' },
      { id: 9, name: '4A', kind: 'input' },
      { id: 8, name: '4Y', kind: 'output' },
    ],
  }),
  '74HC08': quadTwoInput('74HC08', 'Quad 2-input AND'),
  '74HC32': quadTwoInput('74HC32', 'Quad 2-input OR'),
  '74HC86': quadTwoInput('74HC86', 'Quad 2-input XOR'),
  '74HC138': dip({
    name: '74HC138',
    title: '3-to-8 line decoder',
    prefix: 'U',
    left: [
      { id: 1, name: 'A', kind: 'input' },
      { id: 2, name: 'B', kind: 'input' },
      { id: 3, name: 'C', kind: 'input' },
      { id: 4, name: '~G2A', kind: 'input' },
      { id: 5, name: '~G2B', kind: 'input' },
      { id: 6, name: 'G1', kind: 'input' },
      { id: 7, name: '~Y7', kind: 'output' },
      { id: 8, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 16, name: 'VCC', kind: 'power' },
      { id: 15, name: '~Y0', kind: 'output' },
      { id: 14, name: '~Y1', kind: 'output' },
      { id: 13, name: '~Y2', kind: 'output' },
      { id: 12, name: '~Y3', kind: 'output' },
      { id: 11, name: '~Y4', kind: 'output' },
      { id: 10, name: '~Y5', kind: 'output' },
      { id: 9, name: '~Y6', kind: 'output' },
    ],
  }),
  '74HC161': dip({
    name: '74HC161',
    title: '4-bit synchronous binary counter',
    prefix: 'U',
    left: [
      { id: 1, name: '~CLR', kind: 'input' },
      { id: 2, name: 'CLK', kind: 'input' },
      { id: 3, name: 'A', kind: 'input' },
      { id: 4, name: 'B', kind: 'input' },
      { id: 5, name: 'C', kind: 'input' },
      { id: 6, name: 'D', kind: 'input' },
      { id: 7, name: 'ENP', kind: 'input' },
      { id: 8, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 16, name: 'VCC', kind: 'power' },
      { id: 15, name: 'RCO', kind: 'output' },
      { id: 14, name: 'QA', kind: 'output' },
      { id: 13, name: 'QB', kind: 'output' },
      { id: 12, name: 'QC', kind: 'output' },
      { id: 11, name: 'QD', kind: 'output' },
      { id: 10, name: 'ENT', kind: 'input' },
      { id: 9, name: '~LOAD', kind: 'input' },
    ],
  }),
  '74HC595': dip({
    name: '74HC595',
    title: '8-bit serial-in shift register with output latch',
    prefix: 'U',
    left: [
      { id: 1, name: 'QB', kind: 'output' },
      { id: 2, name: 'QC', kind: 'output' },
      { id: 3, name: 'QD', kind: 'output' },
      { id: 4, name: 'QE', kind: 'output' },
      { id: 5, name: 'QF', kind: 'output' },
      { id: 6, name: 'QG', kind: 'output' },
      { id: 7, name: 'QH', kind: 'output' },
      { id: 8, name: 'GND', kind: 'power' },
    ],
    right: [
      { id: 16, name: 'VCC', kind: 'power' },
      { id: 15, name: 'QA', kind: 'output' },
      { id: 14, name: 'SER', kind: 'input' },
      { id: 13, name: '~OE', kind: 'input' },
      { id: 12, name: 'RCLK', kind: 'input' },
      { id: 11, name: 'SRCLK', kind: 'input' },
      { id: 10, name: '~SRCLR', kind: 'input' },
      { id: 9, name: "QH'", kind: 'output' },
    ],
  }),
  PWR_VCC: powerFlag({ name: 'PWR_VCC', title: 'Supply rail', net: 'VCC', side: 'top' }),
  PWR_GND: powerFlag({ name: 'PWR_GND', title: 'Ground', net: 'GND', side: 'bottom' }),
}

const SYMBOLS: ReadonlyMap<string, SymbolDefinition> = new Map(Object.entries(DEFINITIONS))

/**
 * Look up a symbol by name. Lookup is case-insensitive so a model writing
 * `ne555` still resolves.
 *
 * @throws when the symbol is unknown
 */
export function getSymbol(name: string): SymbolDefinition {
  const key = String(name ?? '')
  const direct = SYMBOLS.get(key)
  if (direct) return direct
  const upper = SYMBOLS.get(key.toUpperCase())
  if (upper) return upper
  throw new Error(`unknown symbol ${JSON.stringify(key)}; available: ${symbolNames().join(', ')}`)
}

export function hasSymbol(name: string): boolean {
  try {
    getSymbol(name)
    return true
  } catch {
    return false
  }
}

/** Canonical symbol names, sorted. */
export function symbolNames(): string[] {
  return [...SYMBOLS.keys()].sort()
}

export interface LibraryEntry {
  name: string
  title: string
  prefix: string
  pins: number
  power?: string
}

/** Describe the library for a tool listing. */
export function describeLibrary(): LibraryEntry[] {
  return symbolNames().map((name) => {
    const symbol = SYMBOLS.get(name) as SymbolDefinition
    return {
      name: symbol.name,
      title: symbol.title,
      prefix: symbol.prefix,
      pins: symbol.pins.length,
      ...(symbol.power ? { power: symbol.power } : {}),
    }
  })
}
