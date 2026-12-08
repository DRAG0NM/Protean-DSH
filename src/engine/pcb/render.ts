/**
 * PCB rendering.
 *
 * The board is data, so a preview is just another function of the document.
 * The SVG is deliberately plain: no fonts to fetch, no scripting and no
 * external references, so it renders the same in a browser panel, in an image
 * tag or as an attachment. Both copper layers get their own colour and a
 * `data-layer` marker so a viewer can tell them apart.
 *
 * @module protean/engine/pcb/render
 */

import type { Point } from '../geometry.ts'
import { compareNatural, escapeXml } from '../util.ts'
import {
  DEFAULT_PCB_BOARD,
  placePad,
  type PcbDesign,
  type PcbFootprint,
  type PcbLayer,
  type PcbPad,
  type PcbTrack,
  type PcbVia,
} from './document.ts'

export interface PcbRenderOptions {
  /** Margin around the board, in ticks. */
  padding?: number
  theme?: 'light' | 'dark'
  /** Draw the footprint reference labels; defaults to true. */
  showLabels?: boolean
}

interface PcbTheme {
  background: string
  board: string
  boardStroke: string
  top: string
  topPad: string
  bottom: string
  bottomPad: string
  via: string
  viaHole: string
  silk: string
  text: string
}

const THEMES: Record<'light' | 'dark', PcbTheme> = {
  light: {
    background: '#fbfaf6',
    board: '#3f7d5a',
    boardStroke: '#2f5c43',
    top: '#b5442f',
    topPad: '#cf6a52',
    bottom: '#2f5c86',
    bottomPad: '#4a7cae',
    via: '#d9b44a',
    viaHole: '#2f5c43',
    silk: '#f2ecda',
    text: '#33322c',
  },
  dark: {
    background: '#1b1d1f',
    board: '#2b5540',
    boardStroke: '#497a5f',
    top: '#e0715a',
    topPad: '#ef947f',
    bottom: '#6ea3d8',
    bottomPad: '#93bbe4',
    via: '#e3c46a',
    viaHole: '#1b1d1f',
    silk: '#e6e3da',
    text: '#e6e3da',
  },
}

function number(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

/** Finite point guard so malformed data can never leak a NaN into the SVG. */
function coordinate(point: Point | undefined): Point {
  return { x: number(point?.x), y: number(point?.y) }
}

function boardSize(pcb: PcbDesign): { width: number; height: number } {
  const width = number(pcb.board?.width)
  const height = number(pcb.board?.height)
  return {
    width: width > 0 ? width : DEFAULT_PCB_BOARD.width,
    height: height > 0 ? height : DEFAULT_PCB_BOARD.height,
  }
}

function layerGroup(layer: PcbLayer, className: string, elements: string[]): string[] {
  if (elements.length === 0) return []
  return [`<g class="${className}" data-layer="${layer}">`, ...elements, '</g>']
}

function renderTrack(track: PcbTrack, color: string): string {
  const a = coordinate(track.a)
  const b = coordinate(track.b)
  return `<line class="track" data-layer="${escapeXml(track.layer)}" data-track="${escapeXml(track.id)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" stroke-width="${number(track.width)}" stroke-linecap="round" />`
}

function renderPad(pad: PcbPad, at: Point, color: string, ref: string): string {
  const width = Math.max(0, number(pad.size?.w))
  const height = Math.max(0, number(pad.size?.h))
  if (pad.shape === 'circle') {
    // A circular pad uses its width as the diameter.
    return `<circle class="pad" data-layer="${escapeXml(pad.layer)}" data-ref="${escapeXml(ref)}" data-pad="${escapeXml(pad.id)}" cx="${at.x}" cy="${at.y}" r="${width / 2}" fill="${color}" />`
  }
  return `<rect class="pad" data-layer="${escapeXml(pad.layer)}" data-ref="${escapeXml(ref)}" data-pad="${escapeXml(pad.id)}" x="${at.x - width / 2}" y="${at.y - height / 2}" width="${width}" height="${height}" fill="${color}" />`
}

/**
 * The drilled hole of a through-hole pad, drawn after both copper layers so it
 * reads as a hole through the board rather than a dot on the bottom copper.
 */
function renderPadDrill(pad: PcbPad, at: Point, ref: string, color: string): string | null {
  const radius = Math.max(0, number(pad.drill) / 2)
  if (radius <= 0) return null
  return `<circle class="pad-drill" data-ref="${escapeXml(ref)}" data-pad="${escapeXml(pad.id)}" cx="${at.x}" cy="${at.y}" r="${radius}" fill="${color}" />`
}

function renderVia(via: PcbVia, theme: PcbTheme, index: number): string {
  const at = coordinate(via.at)
  const padRadius = Math.max(0, number(via.pad) / 2)
  const drillRadius = Math.max(0, number(via.drill) / 2)
  return [
    `<circle class="via" data-via="${index}" cx="${at.x}" cy="${at.y}" r="${padRadius}" fill="${theme.via}" />`,
    `<circle class="via-drill" cx="${at.x}" cy="${at.y}" r="${drillRadius}" fill="${theme.viaHole}" />`,
  ].join('\n')
}

function renderFootprintLabel(footprint: PcbFootprint, theme: PcbTheme): string {
  const at = coordinate(footprint.at)
  return `<text class="silk" x="${at.x}" y="${at.y - 36}" font-size="28" fill="${theme.silk}" text-anchor="middle">${escapeXml(footprint.ref)}</text>`
}

/**
 * Render a PCB document as a standalone SVG document.
 *
 * @param pcb the document to draw
 * @param options padding, colour theme and label visibility
 */
export function renderPcbSvg(pcb: PcbDesign, options: PcbRenderOptions = {}): string {
  const theme = THEMES[options.theme ?? 'light']
  const padding = Math.max(0, Math.trunc(options.padding ?? 80))
  const showLabels = options.showLabels ?? true
  const { width, height } = boardSize(pcb)
  const outWidth = width + padding * 2
  const outHeight = height + padding * 2

  const footprints: PcbFootprint[] = Array.isArray(pcb.footprints) ? pcb.footprints : []
  const tracks: PcbTrack[] = Array.isArray(pcb.tracks) ? pcb.tracks : []
  const vias: PcbVia[] = Array.isArray(pcb.vias) ? pcb.vias : []

  const resolvedPads: Array<{ ref: string; pad: PcbPad; at: Point }> = []
  for (const footprint of footprints) {
    const footprintPads: PcbPad[] = Array.isArray(footprint.pads) ? footprint.pads : []
    for (const pad of footprintPads) {
      resolvedPads.push({ ref: footprint.ref, pad, at: placePad(footprint, pad) })
    }
  }
  resolvedPads.sort(
    (a, b) =>
      compareNatural(a.ref, b.ref) || compareNatural(String(a.pad.id), String(b.pad.id)),
  )

  const content: string[] = []
  const orderedTracks = [...tracks].sort((a, b) => compareNatural(a.id, b.id))
  content.push(
    ...layerGroup(
      'bottom',
      'bottom-copper',
      orderedTracks
        .filter((track) => track.layer === 'bottom')
        .map((track) => renderTrack(track, theme.bottom)),
    ),
  )
  content.push(
    ...layerGroup(
      'bottom',
      'bottom-pads',
      resolvedPads
        // A through-hole pad's copper exists on both layers, so it is drawn in
        // each layer group at that layer's colour.
        .filter((entry) => entry.pad.layer === 'bottom' || entry.pad.throughHole === true)
        .map((entry) => renderPad(entry.pad, entry.at, theme.bottomPad, entry.ref)),
    ),
  )
  content.push(
    ...layerGroup(
      'top',
      'top-copper',
      orderedTracks
        .filter((track) => track.layer === 'top')
        .map((track) => renderTrack(track, theme.top)),
    ),
  )
  content.push(
    ...layerGroup(
      'top',
      'top-pads',
      resolvedPads
        .filter((entry) => entry.pad.layer === 'top' || entry.pad.throughHole === true)
        .map((entry) => renderPad(entry.pad, entry.at, theme.topPad, entry.ref)),
    ),
  )

  // Drills go above the top copper: a through hole is a void through the
  // board, not a copper feature of the bottom layer.
  for (const entry of resolvedPads) {
    if (entry.pad.throughHole !== true) continue
    const drill = renderPadDrill(entry.pad, entry.at, entry.ref, theme.background)
    if (drill) content.push(drill)
  }

  const orderedVias = [...vias].sort(
    (a, b) =>
      number(a.at?.y) - number(b.at?.y) || number(a.at?.x) - number(b.at?.x),
  )
  orderedVias.forEach((via, index) => content.push(renderVia(via, theme, index)))

  if (showLabels) {
    const orderedFootprints = [...footprints].sort((a, b) => compareNatural(a.ref, b.ref))
    for (const footprint of orderedFootprints) {
      content.push(renderFootprintLabel(footprint, theme))
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outWidth}" height="${outHeight}" viewBox="0 0 ${outWidth} ${outHeight}" role="img">`,
    `<title>${escapeXml(`PCB with ${footprints.length} footprints, ${tracks.length} tracks and ${vias.length} vias`)}</title>`,
    `<rect class="background" width="${outWidth}" height="${outHeight}" fill="${theme.background}" />`,
    `<g transform="translate(${padding} ${padding})">`,
    `<rect class="board" x="0" y="0" width="${width}" height="${height}" fill="${theme.board}" stroke="${theme.boardStroke}" stroke-width="2" />`,
    ...content,
    '</g>',
    '</svg>',
  ].join('\n')
}
