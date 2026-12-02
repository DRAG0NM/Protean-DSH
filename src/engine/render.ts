/**
 * Schematic rendering.
 *
 * The sheet is data, so a preview is just another function of the document.
 * The SVG here is deliberately plain: no fonts to fetch, no scripting, no
 * external references, so it renders the same in a browser panel, in an image
 * tag or as an attachment.
 *
 * @module protean/engine/render
 */

import { placePin, type Point } from './geometry.ts'
import type { Design, DesignPart } from './design.ts'
import { getSymbol, type SymbolDefinition } from './symbols.ts'
import { compareNatural, escapeXml } from './util.ts'

export interface RenderOptions {
  /** Margin around the drawing, in ticks. */
  padding?: number
  theme?: 'light' | 'dark'
}

interface Theme {
  background: string
  sheet: string
  wire: string
  junction: string
  body: string
  bodyStroke: string
  pin: string
  text: string
  muted: string
  label: string
}

const THEMES: Record<'light' | 'dark', Theme> = {
  light: {
    background: '#fbfaf6',
    sheet: '#ded9c9',
    wire: '#356b4f',
    junction: '#356b4f',
    body: '#fff6e0',
    bodyStroke: '#a2843f',
    pin: '#7a6a45',
    text: '#33322c',
    muted: '#6f6b5c',
    label: '#2f5c86',
  },
  dark: {
    background: '#1b1d1f',
    sheet: '#3a3d40',
    wire: '#7fc9a0',
    junction: '#7fc9a0',
    body: '#2a2620',
    bodyStroke: '#b09250',
    pin: '#c0ab7c',
    text: '#e6e3da',
    muted: '#a09a8b',
    label: '#8fbde6',
  },
}

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function emptyBounds(): Bounds {
  return { minX: Number.POSITIVE_INFINITY, minY: Number.POSITIVE_INFINITY, maxX: Number.NEGATIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY }
}

function grow(bounds: Bounds, point: Point): void {
  bounds.minX = Math.min(bounds.minX, point.x)
  bounds.minY = Math.min(bounds.minY, point.y)
  bounds.maxX = Math.max(bounds.maxX, point.x)
  bounds.maxY = Math.max(bounds.maxY, point.y)
}

function bodyCorners(part: DesignPart, symbol: SymbolDefinition): Point[] {
  return [
    { x: symbol.body.x1, y: symbol.body.y1 },
    { x: symbol.body.x2, y: symbol.body.y1 },
    { x: symbol.body.x2, y: symbol.body.y2 },
    { x: symbol.body.x1, y: symbol.body.y2 },
  ].map((corner) => placePin(corner, part))
}

function boundsOf(design: Design): Bounds {
  const bounds = emptyBounds()
  for (const wire of design.wires) {
    grow(bounds, wire.a)
    grow(bounds, wire.b)
  }
  for (const junction of design.junctions) grow(bounds, junction)
  for (const label of design.labels) grow(bounds, label.at)
  for (const part of design.parts) {
    const symbol = getSymbol(part.symbol)
    for (const corner of bodyCorners(part, symbol)) grow(bounds, corner)
    for (const pin of symbol.pins) grow(bounds, placePin(pin.at, part))
  }
  if (!Number.isFinite(bounds.minX)) {
    return { minX: 0, minY: 0, maxX: design.sheet.width, maxY: design.sheet.height }
  }
  return bounds
}

function textAnchorFor(dx: number): 'start' | 'middle' | 'end' {
  if (dx > 0) return 'start'
  if (dx < 0) return 'end'
  return 'middle'
}

function renderPart(part: DesignPart, theme: Theme): string {
  const symbol = getSymbol(part.symbol)
  const corners = bodyCorners(part, symbol)
  const xs = corners.map((corner) => corner.x)
  const ys = corners.map((corner) => corner.y)
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  const outline = symbol.pins.length <= 2 && right - left < 60

  const pieces: string[] = []
  if (outline) {
    pieces.push(
      `<rect x="${left}" y="${top}" width="${Math.max(1, right - left)}" height="${Math.max(1, bottom - top)}" rx="4" fill="${theme.body}" stroke="${theme.bodyStroke}" stroke-width="2.5" />`,
    )
  } else {
    pieces.push(
      `<rect x="${left}" y="${top}" width="${Math.max(1, right - left)}" height="${Math.max(1, bottom - top)}" fill="${theme.body}" stroke="${theme.bodyStroke}" stroke-width="2.5" />`,
    )
  }

  for (const pin of symbol.pins) {
    const at = placePin(pin.at, part)
    if (symbol.pinLength > 0) {
      const dx = Math.sign(part.at.x - at.x)
      const dy = Math.sign(part.at.y - at.y)
      const inner: Point = {
        x: at.x + (at.x === part.at.x ? 0 : dx * symbol.pinLength),
        y: at.y + (at.y === part.at.y ? 0 : dy * symbol.pinLength),
      }
      pieces.push(
        `<line x1="${at.x}" y1="${at.y}" x2="${inner.x}" y2="${inner.y}" stroke="${theme.pin}" stroke-width="2" />`,
      )
    }
    const dx = Math.sign(at.x - part.at.x)
    const dy = Math.sign(at.y - part.at.y)
    const label: Point = { x: at.x + dx * 16 - (dx === 0 ? 0 : 0), y: at.y + dy * 10 + 6 }
    pieces.push(
      `<text x="${label.x}" y="${label.y}" font-size="20" fill="${theme.muted}" text-anchor="${textAnchorFor(dx)}">${escapeXml(pin.id)}</text>`,
    )
  }

  const centerX = (left + right) / 2
  pieces.push(
    `<text x="${centerX}" y="${top - 10}" font-size="32" font-weight="600" fill="${theme.text}" text-anchor="middle">${escapeXml(part.ref)}</text>`,
  )
  if (part.value) {
    pieces.push(
      `<text x="${centerX}" y="${bottom + 30}" font-size="28" fill="${theme.muted}" text-anchor="middle">${escapeXml(part.value)}</text>`,
    )
  }
  return pieces.join('')
}

/**
 * Render a design as a standalone SVG document.
 *
 * @param design the document to draw
 * @param options padding and colour theme
 */
export function renderSvg(design: Design, options: RenderOptions = {}): string {
  const theme = THEMES[options.theme ?? 'light']
  const padding = Math.max(0, Math.trunc(options.padding ?? 60))
  const bounds = boundsOf(design)
  const width = Math.max(1, bounds.maxX - bounds.minX) + padding * 2
  const height = Math.max(1, bounds.maxY - bounds.minY) + padding * 2
  const offsetX = padding - bounds.minX
  const offsetY = padding - bounds.minY

  const parts = [...design.parts].sort((a, b) => compareNatural(a.ref, b.ref))
  const content: string[] = []

  for (const label of design.labels) {
    content.push(
      `<rect x="${label.at.x - 6}" y="${label.at.y - 6}" width="12" height="12" fill="${theme.label}" />`,
      `<text x="${label.at.x + 12}" y="${label.at.y - 8}" font-size="26" fill="${theme.label}">${escapeXml(label.net)}</text>`,
    )
  }
  for (const wire of design.wires) {
    content.push(
      `<line x1="${wire.a.x}" y1="${wire.a.y}" x2="${wire.b.x}" y2="${wire.b.y}" stroke="${theme.wire}" stroke-width="3.5" stroke-linecap="square" />`,
    )
  }
  for (const junction of design.junctions) {
    content.push(
      `<circle cx="${junction.x}" cy="${junction.y}" r="9" fill="${theme.junction}" />`,
    )
  }
  for (const part of parts) content.push(renderPart(part, theme))

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">`,
    `<title>${escapeXml(`Schematic with ${design.parts.length} parts and ${design.wires.length} wires`)}</title>`,
    `<rect width="${width}" height="${height}" fill="${theme.background}" />`,
    `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="${theme.sheet}" stroke-width="1" />`,
    `<g transform="translate(${offsetX} ${offsetY})">`,
    ...content,
    '</g>',
    '</svg>',
  ].join('\n')
}
