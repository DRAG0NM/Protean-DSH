/**
 * Export a design as an OrCAD Capture 9.2 style graphical EDIF 2.0.0 document.
 *
 * Proteus (Labcenter) imports schematics through `File > Import ECAD Files`,
 * and the only model it accepts is the *graphical* EDIF export produced by
 * OrCAD Capture: part cells with a `SCHEMATIC` view and a `symbol` block,
 * placed instances, and nets whose wires carry geometry. A plain EDIF netlist
 * (`Create Netlist > EDIF 2.0.0`) is not enough 鈥?the importer rebuilds a
 * schematic and then compares its own netlist against the one in the file.
 *
 * The dialect written here mirrors the OrCAD 9.2 export (`cap2edi 2.9`) that
 * Proteus documents support for:
 *
 * - one library per source library, the design library last and named after
 *   the design; the root cell is that design's page;
 * - symbol cells: `(view (rename NORMAL "Normal") (viewType SCHEMATIC) ...)`
 *   with an interface `designator` (refdes prefix) and one `port` per pin,
 *   plus a `symbol` block holding the bounding box, pin stubs and body path;
 * - instances: `(rename I<n> "I<n>")`, `(viewRef NORMAL (cellRef ...))`,
 *   `(transform (origin ...))`, `(designator (stringDisplay ...))` and the
 *   `VALUE` property;
 * - nets: `(net (rename ...) (joined (portRef <pinId> (instanceRef <id>))) ...)`
 *   with wire paths as `(figure WIRE (path (pointList ...)))`;
 * - power flags become design-level interface ports plus page-level
 *   `portImplementation` placements of a `CAPSYM` graphic cell, which is how
 *   OrCAD encodes global power nets.
 *
 * Coordinates are Protean ticks (0.01 in). OrCAD's 9.2 unit is 1/100 mil, so
 * one tick is 1000 units; this module scales by a smaller factor (100 units
 * per tick) so that the 100-tick pin pitch of the built-in DIP symbols lands on
 * OrCAD's standard 100 mil pin spacing, which is what the importer expects.
 *
 * Nothing here mutates the design and the output is deterministic: a fixed
 * timestamp is written unless the caller supplies one.
 *
 * @module protean/engine/interop/edif
 */

import { canonicalize, type Design, type DesignPart } from '../design.ts'
import { deriveNetlist, type Net } from '../nets.ts'
import { getSymbol, type SymbolDefinition } from '../symbols.ts'
import { compareNatural } from '../util.ts'

/** Options controlling the EDIF document. */
export interface EdifExportOptions {
  /** Design name used for the document, the last library and its root cell. */
  name?: string
  /** EDIF units per schematic tick; the default keeps DIP pin pitch at 100 mil. */
  unitsPerTick?: number
  /** Time stamp written into the status block, in OrCAD order: Y M D h m s. */
  timestamp?: [number, number, number, number, number, number]
}

const DEFAULT_UNITS_PER_TICK = 100
const DEFAULT_NAME = 'PROTEAN'
const PART_LIBRARY = 'PROTEAN_LIB'
const CAPSYM_LIBRARY = 'CAPSYM'
const DEFAULT_TIMESTAMP: [number, number, number, number, number, number] = [2026, 1, 1, 0, 0, 0]

/**
 * Escape arbitrary text as an EDIF identifier.
 *
 * EDIF identifiers are case-insensitive and limited to letters, digits and
 * `_`, and may not start with a digit. OrCAD's exporter prefixes such names
 * with `&` and spells every other character as `_<decimal code>_`; this
 * function does the same so that names like `74HC00` or `+5V` survive a round
 * trip with their display text intact.
 */
export function edifIdentifier(text: string): string {
  const raw = String(text ?? '')
  let body = ''
  for (const char of raw) {
    if (/[A-Za-z0-9_]/.test(char)) body += char
    else body += `_${char.codePointAt(0) ?? 0}_`
  }
  if (body.length === 0) body = 'EMPTY'
  // OrCAD prefixes `&` when the display text could not start an identifier (a
  // leading digit or punctuation), and not merely because a space had to be
  // escaped somewhere inside the name.
  if (!/^[A-Za-z_]/.test(raw)) body = `&${body}`
  return body
}

/** Quote text as an EDIF string literal. */
export function edifString(text: string): string {
  const escaped = String(text ?? '')
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/%/g, '%37%')
    .replace(/"/g, '%34%')
  return `"${escaped}"`
}

interface Context {
  units: number
  design: Design
  designName: string
  timestamp: [number, number, number, number, number, number]
}

/** A point in EDIF space: ticks map to units and the Y axis is flipped. */
function edifPoint(context: Context, x: number, y: number): string {
  const ux = Math.round(x * context.units)
  const uy = Math.round(-y * context.units)
  return `(pt ${ux === 0 ? 0 : ux} ${uy === 0 ? 0 : uy})`
}

/** Render a `pointList` from a list of schematic points. */
function pointList(context: Context, points: Array<[number, number]>): string {
  return `(pointList ${points.map(([x, y]) => edifPoint(context, x, y)).join(' ')})`
}

class Writer {
  private lines: string[] = []
  private depth = 0

  open(head: string): this {
    this.lines.push(`${'  '.repeat(this.depth)}(${head}`)
    this.depth += 1
    return this
  }

  line(text: string): this {
    this.lines.push(`${'  '.repeat(this.depth)}${text}`)
    return this
  }

  close(): this {
    this.depth -= 1
    this.lines.push(`${'  '.repeat(this.depth)})`)
    return this
  }

  toString(): string {
    if (this.depth !== 0) {
      throw new Error(`internal error: EDIF writer finished with ${this.depth} unclosed form(s)`)
    }
    return `${this.lines.join('\n')}\n`
  }
}

/** All symbols a design places, excluding power flags, sorted by name. */
function symbolsUsed(design: Design): SymbolDefinition[] {
  const names = new Set<string>()
  for (const part of design.parts) {
    const symbol = getSymbol(part.symbol)
    if (!symbol.power) names.add(symbol.name)
  }
  return [...names].sort(compareNatural).map((name) => getSymbol(name))
}

/** Technology block shared by every library (unit scale, figure groups, grid). */
function writeTechnology(writer: Writer): void {
  writer.open('technology')
  writer.line('(numberDefinition (scale 1 (e 254 -9) (unit DISTANCE)))')
  const groups: Array<[string, number, number, string | null]> = [
    ['BODY', 1000, 8000, null],
    ['COMMENT', 1000, 5000, 'Courier New'],
    ['PINNAME', 1000, 5000, 'Arial'],
    ['PINNUMBER', 1000, 5000, 'Arial'],
    ['PORT', 1000, 5000, 'Arial'],
    ['PROPERTY', 1000, 5000, 'Arial'],
    ['PARTREFERENCE', 1000, 5000, 'Arial'],
    ['PARTVALUE', 1000, 5000, 'Arial'],
    ['WIRE', 1000, 5000, null],
  ]
  for (const [name, pathWidth, textHeight, font] of groups) {
    writer.open(`figureGroup ${name}`)
    writer.line(`(pathWidth ${pathWidth})`)
    writer.line(`(textHeight ${textHeight})`)
    if (font) {
      writer.line(`(property (rename FONT "font") (string ${edifString(font)}))`)
    }
    writer.close()
  }
  writer.line('(userData GRIDRESOLUTION (integer 10000 10000))')
  writer.close()
}

/** Pin stub direction in symbol space: from the connection point to the body. */
function pinInward(symbol: SymbolDefinition, side: string, length: number): [number, number] {
  switch (side) {
    case 'left':
      return [length, 0]
    case 'right':
      return [-length, 0]
    case 'top':
      return [0, length]
    case 'bottom':
      return [0, -length]
    default:
      return [0, 0]
  }
}

/** Identify an electrical pin direction; passive/power pins carry none. */
function portDirection(kind: string): string | null {
  switch (kind) {
    case 'input':
      return 'INPUT'
    case 'output':
      return 'OUTPUT'
    case 'bidir':
      return 'INOUT'
    case 'open':
      return 'INOUT'
    default:
      return null
  }
}

/** Write one part-type cell (a symbol plus its pins) into the part library. */
function writeSymbolCell(writer: Writer, context: Context, symbol: SymbolDefinition): void {
  writer.open(`cell (rename ${edifIdentifier(symbol.name)} ${edifString(symbol.name)})`)
  writer.line('(cellType GENERIC)')
  writer.open('view (rename NORMAL "Normal")')
  writer.line('(viewType SCHEMATIC)')
  writer.open('interface')
  if (symbol.prefix) writer.line(`(designator ${edifString(symbol.prefix)})`)
  symbol.pins.forEach((pin, index) => {
    writer.open(`port (rename &${index + 1} ${edifString(pin.name || pin.id)})`)
    const direction = portDirection(pin.kind)
    if (direction) writer.line(`(direction ${direction})`)
    writer.line(`(designator ${edifString(pin.id)})`)
    if (pin.kind === 'power') {
      writer.line('(property (rename PORTTYPE "PORTTYPE") (string "supply") (owner "Schematic_TSC"))')
    } else {
      writer.line('(property (rename PORTTYPE "PORTTYPE") (string "nonLogical") (owner "Schematic_TSC"))')
    }
    writer.line('(property (rename PIN_SHARED "Pin_Shared") (string "FALSE") (owner "DataXpress"))')
    writer.line(`(property (rename ORDER "Order") (string "${index}") (owner "OrCAD"))`)
    writer.line('(property (rename LONG "Long") (string "False") (owner "OrCAD"))')
    writer.line('(property (rename CLOCK "Clock") (string "False") (owner "OrCAD"))')
    writer.line('(property (rename DOT "Dot") (string "False") (owner "OrCAD"))')
    writer.line('(property (rename PIN_NUMBER_IS_VISIBLE "Pin Number Is Visible") (string "True") (owner "OrCAD"))')
    writer.close()
  })
  writer.line(`(property (rename NAME "Name") (string ${edifString(`${symbol.name}.Normal`)}) (owner "OrCAD"))`)
  if (symbol.title) {
    writer.line(`(property (rename DESCRIPTION "Description") (string ${edifString(symbol.title)}) (owner "OrCAD"))`)
  }
  writer.line('(property (rename PIN_NUMBERS_VISIBLE "Pin Numbers Visible") (string "True") (owner "OrCAD"))')
  writer.line(
    `(property (rename PIN_NAMES_VISIBLE "Pin Names Visible") (string "${symbol.pins.length > 2 ? 'True' : 'False'}") (owner "OrCAD"))`,
  )
  // In EDIF 2.0.0 the drawing lives inside `interface`, next to the ports; an
  // exporter that makes it a sibling of `interface` is told by Proteus that the
  // cell has no symbol.
  writer.open('symbol')
  writer.line('(commentGraphics)')
  const body = symbol.body
  let minX = body.x1
  let maxX = body.x2
  let minY = body.y1
  let maxY = body.y2
  for (const pin of symbol.pins) {
    minX = Math.min(minX, pin.at.x)
    maxX = Math.max(maxX, pin.at.x)
    minY = Math.min(minY, pin.at.y)
    maxY = Math.max(maxY, pin.at.y)
  }
  writer.line(`(boundingBox (rectangle ${edifPoint(context, minX, minY)} ${edifPoint(context, maxX, maxY)}))`)
  symbol.pins.forEach((pin, index) => {
    const [dx, dy] = pinInward(symbol, pin.side, symbol.pinLength)
    const width = body.x2 - body.x1
    const named = (pin.side === 'left' || pin.side === 'right') && width > 0
    if (named) {
      // OrCAD gives a pin's name display position inside the body, well away
      // from the pin number, which is what keeps the two from overlapping.
      const justify = pin.side === 'left' ? 'CENTERLEFT' : 'CENTERRIGHT'
      const nameX = pin.side === 'left' ? body.x1 + width * 0.2 : body.x2 - width * 0.2
      writer.open(
        `portImplementation (name &${index + 1} (display PINNAME (justify ${justify}) (origin ${edifPoint(
          context,
          nameX,
          pin.at.y,
        )})))`,
      )
    } else {
      writer.open(`portImplementation &${index + 1}`)
    }
    writer.line(`(connectLocation (figure PORT (dot ${edifPoint(context, pin.at.x, pin.at.y)})))`)
    if (symbol.pinLength > 0) {
      writer.line(
        `(figure BODY (path ${pointList(context, [
          [pin.at.x, pin.at.y],
          [pin.at.x + dx, pin.at.y + dy],
        ])}))`,
      )
    }
    writer.line(
      `(keywordDisplay DESIGNATOR (display PINNUMBER (justify UPPERLEFT) (orientation R90) (origin ${edifPoint(
        context,
        pin.at.x + dx / 8,
        pin.at.y + dy / 8,
      )})))`,
    )
    writer.close()
  })
  const corners: Array<[number, number]> = [
    [body.x1, body.y1],
    [body.x2, body.y1],
    [body.x2, body.y2],
    [body.x1, body.y2],
    [body.x1, body.y1],
  ]
  writer.line(`(figure BODY (path ${pointList(context, corners)}))`)
  writer.line(
    `(keywordDisplay DESIGNATOR (display PROPERTY (justify LOWERLEFT) (origin ${edifPoint(context, body.x1, body.y1 - 60)})))`,
  )
  writer.line(
    `(propertyDisplay VALUE (display PROPERTY (justify UPPERLEFT) (origin ${edifPoint(context, body.x1, body.y1 - 10)})))`,
  )
  writer.close()
  writer.close()
  writer.close()
  writer.close()
}

/** Write the CAPSYM library: graphic power symbols placed through ports. */
function writeCapsymLibrary(writer: Writer): void {
  writer.open(`library (rename ${CAPSYM_LIBRARY} ${edifString(CAPSYM_LIBRARY)})`)
  writer.line('(EDIFLevel 0)')
  writeTechnology(writer)
  const powerCells: Array<{ name: string; paths: Array<Array<[number, number]>> }> = [
    {
      name: 'VCC_BAR',
      paths: [
        [
          [0, 0],
          [0, 10000],
        ],
        [
          [-3000, 10000],
          [3000, 10000],
        ],
      ],
    },
    {
      name: 'GND_SIGNAL',
      paths: [
        [
          [0, 0],
          [0, -10000],
        ],
        [
          [-3000, -10000],
          [3000, -10000],
        ],
        [
          [-2000, -12000],
          [2000, -12000],
        ],
        [
          [-1000, -14000],
          [1000, -14000],
        ],
      ],
    },
  ]
  for (const cell of powerCells) {
    writer.open(`cell (rename ${edifIdentifier(cell.name)} ${edifString(cell.name)})`)
    writer.line('(cellType GENERIC)')
    writer.open('view (rename NORMAL "Normal")')
    writer.line('(viewType GRAPHIC)')
    writer.open('interface')
    writer.line('(property (rename EDIFHOTSPOT "EDIFhotspot") (string "(pt 0 0)") (owner "DataXpress"))')
    writer.line('(property (rename ORCADVIEWTYPE "OrCADViewType") (string "GLOBAL_SYMBOL") (owner "DataXpress"))')
    writer.line(`(property (rename NAME "Name") (string ${edifString(cell.name)}) (owner "OrCAD"))`)
    writer.close()
    writer.open('contents')
    writer.line('(commentGraphics)')
    writer.open('figure BODY')
    for (const path of cell.paths) {
      writer.line(`(path ${pointListRaw(path)})`)
    }
    writer.close()
    writer.close()
    writer.close()
    writer.close()
  }
  writer.close()
}

/** Raw point list in EDIF space (symbol library coordinates are already units). */
function pointListRaw(points: Array<[number, number]>): string {
  return `(pointList ${points.map(([x, y]) => `(pt ${x === 0 ? 0 : x} ${y === 0 ? 0 : y})`).join(' ')})`
}

interface PartInfo {
  part: DesignPart
  /** Instance id used by `instanceRef`. */
  id: string
  symbol: SymbolDefinition
  /** Port id per pin id, e.g. pin "14" -> `&14`. */
  portOfPin: Map<string, string>
}

/** Assign deterministic instance ids to the parts that become instances. */
function collectParts(design: Design): PartInfo[] {
  const infos: PartInfo[] = []
  const sorted = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  let instanceIndex = 0
  for (const part of sorted) {
    const symbol = getSymbol(part.symbol)
    if (symbol.power) continue
    instanceIndex += 1
    const portOfPin = new Map<string, string>()
    symbol.pins.forEach((pin, index) => portOfPin.set(pin.id, `&${index + 1}`))
    infos.push({ part, id: `I${instanceIndex}`, symbol, portOfPin })
  }
  return infos
}

/** Which power graphic a net should use. */
function powerCellFor(name: string): string {
  return /gnd|vss|ground|0v/i.test(name) ? 'GND_SIGNAL' : 'VCC_BAR'
}

/** Map a part's placement to an OrCAD transform orientation token, if any. */
function orientationToken(part: DesignPart): string | null {
  const rotation = Number(part.rotation ?? 0)
  const mirror = String(part.mirror ?? 'none')
  const turn = rotation === 0 ? '' : `R${rotation}`
  if (mirror === 'none' || mirror === '') return turn === '' ? null : turn
  if (mirror === 'x') return `MX${turn}`
  if (mirror === 'y') return `MY${turn}`
  return turn === '' ? null : turn
}

/** Write one placed instance. */
function writeInstance(writer: Writer, context: Context, info: PartInfo): void {
  const { part, symbol } = info
  writer.open(`instance (rename ${info.id} ${edifString(info.id)})`)
  writer.line(`(viewRef NORMAL (cellRef ${edifIdentifier(symbol.name)} (libraryRef ${PART_LIBRARY})))`)
  const orientation = orientationToken(part)
  writer.line(
    `(transform ${orientation ? `(orientation ${orientation}) ` : ''}(origin ${edifPoint(context, part.at.x, part.at.y)}))`,
  )
  writer.line(
    `(designator (stringDisplay ${edifString(part.ref)} (display PARTREFERENCE (justify LOWERLEFT) (origin ${edifPoint(
      context,
      part.at.x + symbol.body.x1,
      part.at.y + symbol.body.y1 - 60,
    )}))))`,
  )
  if (part.value) {
    writer.line(`(property (rename VALUE "Value") (string ${edifString(part.value)}) (owner "OrCAD"))`)
  }
  for (const [key, value] of Object.entries(part.properties ?? {}).sort(([a], [b]) => compareNatural(a, b))) {
    writer.line(
      `(property (rename ${edifIdentifier(key)} ${edifString(key)}) (string ${edifString(value)}) (owner "OrCAD"))`,
    )
  }
  writer.close()
}

/** Write the design library: root page, instances, power symbols and nets. */
function writeDesignLibrary(writer: Writer, context: Context, parts: PartInfo[], netlist: ReturnType<typeof deriveNetlist>): void {
  const design = context.design
  const rootName = context.designName
  writer.open(`library (rename ${edifIdentifier(rootName)} ${edifString(rootName)})`)
  writer.line('(EDIFLevel 0)')
  writeTechnology(writer)
  writer.open(`cell (rename ${edifIdentifier(rootName)} ${edifString(rootName)})`)
  writer.line('(cellType GENERIC)')
  writer.open('view (rename &1 "1")')
  writer.line('(viewType SCHEMATIC)')
  const powerNets = [...new Set(netlist.nets.filter((net) => net.power).map((net) => net.power as string))].sort(
    compareNatural,
  )
  writer.open('interface')
  for (const name of powerNets) {
    writer.open(`port (rename ${edifIdentifier(name)} ${edifString(name)})`)
    writer.line('(property (rename PORTTYPE "PORTTYPE") (string "supply") (owner "Schematic_TSC"))')
    const subtype = /gnd|vss|ground|0v/i.test(name) ? 'generalGround' : 'power'
    writer.line(`(property (rename SUPPLYTYPE "SUPPLYTYPE") (string "${subtype}") (owner "Schematic_TSC"))`)
    writer.line(
      `(property (rename IMPLICITPORTCLASS "IMPLICITPORTCLASS") (string ${edifString(name)}) (owner "Schematic_TSC"))`,
    )
    writer.close()
  }
  writer.close()
  writer.open('contents')
  writer.open('page (rename PAGE1 "page1.SCH")')
  writer.line(
    `(pageSize (rectangle (pt 0 0) (pt ${Math.round(design.sheet.width * context.units)} ${Math.round(
      -design.sheet.height * context.units,
    )})))`,
  )
  writer.line('(commentGraphics)')
  for (const info of parts) writeInstance(writer, context, info)
  const powerParts = [...design.parts].filter((part) => getSymbol(part.symbol).power).sort((a, b) => compareNatural(a.ref, b.ref))
  let powerIndex = 0
  for (const part of powerParts) {
    const symbol = getSymbol(part.symbol)
    const netName = symbol.power as string
    powerIndex += 1
    writer.open(`portImplementation ${edifIdentifier(netName)}`)
    writer.line(`(connectLocation (figure PORT (dot ${edifPoint(context, part.at.x, part.at.y)})))`)
    writer.open(`instance (rename XGRINST${powerIndex} ${edifString(`XGRINST${powerIndex}`)})`)
    writer.line(
      `(viewRef NORMAL (cellRef ${edifIdentifier(powerCellFor(netName))} (libraryRef ${CAPSYM_LIBRARY})))`,
    )
    writer.line(`(transform (origin ${edifPoint(context, part.at.x, part.at.y)}))`)
    writer.close()
    writer.close()
  }
  const wireById = new Map(design.wires.map((wire) => [wire.id, wire]))
  for (const net of netlist.nets) {
    writeNet(writer, context, net, parts, wireById)
  }
  writer.close()
  writer.close()
  writer.close()
  writer.close()
  writer.close()
}

/** Write one net with its pins (and power port) and its wire geometry. */
function writeNet(
  writer: Writer,
  context: Context,
  net: Net,
  parts: PartInfo[],
  wireById: Map<string, { id: string; a: { x: number; y: number }; b: { x: number; y: number } }>,
): void {
  const partByRef = new Map(parts.map((info) => [info.part.ref, info]))
  const netName = net.name
  writer.open(`net (rename ${edifIdentifier(netName)} ${edifString(netName)})`)
  writer.open('joined')
  for (const pin of net.pins) {
    const info = partByRef.get(pin.ref)
    if (!info) continue
    const portId = info.portOfPin.get(pin.pin)
    if (!portId) continue
    writer.line(`(portRef ${portId} (instanceRef ${info.id}))`)
  }
  if (net.power) {
    writer.line(`(portRef ${edifIdentifier(net.power)})`)
  }
  writer.close()
  const wireIds = [...net.wires].sort(compareNatural)
  if (wireIds.length > 0) {
    writer.open('figure WIRE')
    for (const id of wireIds) {
      const wire = wireById.get(id)
      if (!wire) continue
      writer.line(
        `(path ${pointList(context, [
          [wire.a.x, wire.a.y],
          [wire.b.x, wire.b.y],
        ])})`,
      )
    }
    writer.close()
  }
  writer.close()
}

/**
 * Export a design as an OrCAD 9.2 style graphical EDIF 2.0.0 document that
 * Proteus can import through `File > Import ECAD Files`.
 */
export function exportEdif(design: Design, options: EdifExportOptions = {}): string {
  const units = options.unitsPerTick ?? DEFAULT_UNITS_PER_TICK
  if (!Number.isFinite(units) || units <= 0) throw new Error('unitsPerTick must be a positive number')
  // Canonical form first: the same schematic must produce the same bytes no
  // matter how its wires were ordered when they were added.
  const normalized = canonicalize(design)
  const context: Context = {
    units,
    design: normalized,
    designName: options.name ?? DEFAULT_NAME,
    timestamp: options.timestamp ?? DEFAULT_TIMESTAMP,
  }
  const symbols = symbolsUsed(normalized)
  const parts = collectParts(normalized)
  const netlist = deriveNetlist(normalized)
  const writer = new Writer()
  writer.open('EDIF')
  writer.line(`(rename ${edifIdentifier(context.designName)} ${edifString(context.designName)})`)
  writer.line('(EDIFVersion 2 0 0)')
  writer.line('(EDIFLevel 0)')
  writer.line('(keywordMap (keywordLevel 0))')
  writer.open('status')
  writer.open('written')
  writer.line(`(timeStamp ${context.timestamp.join(' ')})`)
  writer.line('(dataOrigin "OrCAD Capture on WIN32 EDX ID 0")')
  writer.line('(program "cap2edi - Engineering DataXpress, Inc." (version "2.9 - OrCAD Capture Version 9.20"))')
  writer.close()
  writer.close()
  writer.open(`library (rename ${PART_LIBRARY} ${edifString(PART_LIBRARY)})`)
  writer.line('(EDIFLevel 0)')
  writeTechnology(writer)
  for (const symbol of symbols) writeSymbolCell(writer, context, symbol)
  writer.close()
  writeCapsymLibrary(writer)
  writeDesignLibrary(writer, context, parts, netlist)
  // The design form is what tells the importer which library/cell is the root
  // schematic; without it the file parses but nothing is placed on a sheet.
  writer.open(`design (rename ${edifIdentifier(context.designName)} ${edifString(context.designName)})`)
  writer.line(`(cellRef ${edifIdentifier(context.designName)} (libraryRef ${edifIdentifier(context.designName)}))`)
  writer.close()
  writer.close()
  return writer.toString()
}


