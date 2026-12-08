/**
 * Proteus simulator model properties, as an ASCII Data Import (ADI) script.
 *
 * Proteus's EDIF importer rebuilds the *drawing* faithfully but creates plain
 * library devices for the parts; it does not copy the simulator model that the
 * vendor device of the same name would have. The Proteus simulator does read
 * model properties from a placed component, and `Tools > ASCII Data Import
 * Tool` is the supported way to assign them: the script below attaches the
 * built-in `PRIMITIVE` model to every imported part that has one.
 *
 * The device names are the ones the symbol library uses — the same names
 * Proteus gives its simulator primitives (`LOGICSTATE`, `LOGICPROBE`, `NOT`,
 * `AND_2`, ...), and the pin names (`D0`, `D1`, `Q`) are the ones those
 * primitives expect. The assignment is hidden so it does not clutter the
 * sheet with property labels.
 *
 * @module protean/engine/interop/adi
 */

import type { Design } from '../design.ts'
import { getSymbol } from '../symbols.ts'
import { compareNatural } from '../util.ts'

/**
 * Symbol name to the `PRIMITIVE` value Proteus's simulator resolves for the
 * matching built-in device. Symbols absent from this table are physical parts
 * (resistors, IC packages) that need a real model assigned in Proteus.
 */
export const PROTEUS_PRIMITIVE_MODELS: Readonly<Record<string, string>> = Object.freeze({
  LOGICSTATE: 'DIGITAL,RTDSTATE',
  LOGICPROBE: 'DIGITAL,RTDPROBE',
  NOT: 'DIGITAL,INVERTER',
  AND_2: 'DIGITAL',
  OR_2: 'DIGITAL',
  NAND_2: 'DIGITAL',
  NOR_2: 'DIGITAL',
  XOR_2: 'DIGITAL',
  AND_3: 'DIGITAL',
  OR_3: 'DIGITAL',
  NAND_3: 'DIGITAL',
  NOR_3: 'DIGITAL',
})

/**
 * Write the ADI script that assigns simulator models to the imported parts.
 *
 * The file is applied with `Tools > ASCII Data Import Tool` after the EDIF
 * document is imported, and before simulation. Only parts whose symbol has a
 * known Proteus model appear; a design with none of them produces a script with
 * no assignments, which is harmless to apply.
 */
export function exportProteusAdi(design: Design): string {
  const devices = new Set<string>()
  for (const part of design.parts) {
    const symbol = getSymbol(part.symbol)
    if (symbol.power) continue
    if (PROTEUS_PRIMITIVE_MODELS[symbol.name]) devices.add(symbol.name)
  }
  const names = [...devices].sort(compareNatural)
  const lines = [
    '; Protean - Proteus simulator model properties.',
    '; Import design.edf with File > Import ECAD Files, then apply this file',
    '; with Tools > ASCII Data Import Tool before starting the simulation.',
    '; The imported parts are plain library devices; this attaches the matching',
    '; built-in model by device name and hides the property from the drawing.',
  ]
  for (const name of names) {
    const model = PROTEUS_PRIMITIVE_MODELS[name] as string
    lines.push(`IF DEVICE=${JSON.stringify(name)}`)
    lines.push(`PRIMITIVE=${JSON.stringify(model)},HIDE`)
    lines.push('END')
  }
  lines.push('')
  return lines.join('\n')
}
