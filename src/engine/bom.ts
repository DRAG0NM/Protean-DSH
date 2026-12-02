/**
 * Bill of materials.
 *
 * Grouping is by symbol and value, which is what a person orders: two 10k
 * resistors are one line whether they sit at R1 and R4 or at R7 and R40.
 * Power flags are symbols, not goods, so they never appear.
 *
 * @module protean/engine/bom
 */

import { getSymbol } from './symbols.ts'
import type { Design } from './design.ts'
import { compareNatural } from './util.ts'

export interface BomLine {
  symbol: string
  value: string
  quantity: number
  refs: string[]
  properties: Record<string, string>
}

export interface Bom {
  version: number
  generatedBy: string
  items: BomLine[]
  totalParts: number
  totalLines: number
}

const CSV_HEADER = 'Symbol,Value,Quantity,References'

/** Quote a CSV field when it contains a delimiter, quote or newline. */
function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
  return value
}

/**
 * Build the bill of materials for a design.
 *
 * @param design
 * @returns grouped lines, sorted by symbol then value
 */
export function buildBom(design: Design): Bom {
  interface Group {
    symbol: string
    value: string
    refs: string[]
    properties: Record<string, string>
  }
  const groups = new Map<string, Group>()

  for (const part of design.parts) {
    const symbol = getSymbol(part.symbol)
    if (symbol.excludeFromBom) continue
    const value = String(part.value ?? '')
    const key = `${symbol.name}\u0000${value}`
    const existing = groups.get(key)
    if (existing) {
      existing.refs.push(part.ref)
      continue
    }
    groups.set(key, {
      symbol: symbol.name,
      value,
      refs: [part.ref],
      properties: { ...(part.properties ?? {}) },
    })
  }

  const items: BomLine[] = [...groups.values()]
    .map((group) => ({
      symbol: group.symbol,
      value: group.value,
      quantity: group.refs.length,
      refs: [...group.refs].sort(compareNatural),
      properties: group.properties,
    }))
    .sort(
      (a, b) =>
        compareNatural(a.symbol, b.symbol) ||
        (a.value < b.value ? -1 : a.value > b.value ? 1 : 0),
    )

  return {
    version: 1,
    generatedBy: 'protean',
    items,
    totalParts: items.reduce((sum, item) => sum + item.quantity, 0),
    totalLines: items.length,
  }
}

/**
 * Render the BOM as CSV, with a stable header and one row per line.
 *
 * @param bom
 */
export function bomToCsv(bom: Bom): string {
  const rows = [CSV_HEADER]
  for (const item of bom.items) {
    rows.push(
      [
        csvField(item.symbol),
        csvField(item.value),
        csvField(String(item.quantity)),
        csvField(item.refs.join(' ')),
      ].join(','),
    )
  }
  return `${rows.join('\n')}\n`
}

/**
 * Render the BOM as a fixed-width table for chat output.
 *
 * @param bom
 */
export function bomToTable(bom: Bom): string {
  if (bom.items.length === 0) return 'No parts on the sheet.'
  const rows = bom.items.map((item) => [item.symbol, item.value || '-', String(item.quantity), item.refs.join(' ')])
  const header = ['Symbol', 'Value', 'Qty', 'Refs']
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => (row[column] as string).length)),
  )
  const line = (cells: string[]): string =>
    cells.map((cell, index) => cell.padEnd(widths[index] as number)).join('  ').trimEnd()
  return [line(header), widths.map((width) => '-'.repeat(width)).join('  '), ...rows.map(line)].join('\n')
}
