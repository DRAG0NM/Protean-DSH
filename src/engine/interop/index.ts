/**
 * Interchange formats: documents written for other EDA tools.
 *
 * The first is an OrCAD-compatible graphical EDIF export that Proteus imports
 * through `File > Import ECAD Files`. It lives outside the PCB and schematic
 * models on purpose: an exporter reads a design and produces text, exactly like
 * the renderer, and nothing in the engine depends on it.
 *
 * @module protean/engine/interop
 */

export * from './adi.ts'
export * from './edif.ts'
