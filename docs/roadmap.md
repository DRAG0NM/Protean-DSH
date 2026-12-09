# Roadmap & Technical Boundaries

This document tracks planned engineering milestones and deliberate scope boundaries that sit behind Protean's public surface. For current architecture decisions, see [docs/design.md](design.md).

## Planned milestones

- **Vendor device libraries.** Parse commercial `.LIB` files into symbol definitions with pin mappings, electrical types and package properties.
- **No-connect semantics.** Allow explicit no-connect markers on unused pins inside multi-gate packages (for example spare gates in a `74HC00` or `74HC04`) so ERC distinguishes deliberate unused pins from wiring omissions.
- **PCB fabrication layers & handoff.** Extend the two-layer copper model (`top`, `bottom`, pads, tracks, vias and plated drills) with silkscreen, solder mask, multi-layer stackups and fabrication output (Gerber / Pick-and-Place).
- **Routing-aware placement & wire avoidance.** Upgrade `autoPlace` to weigh wire-length and congestion cost, and teach schematic routing to avoid existing wires alongside symbol bodies and pins.
- **Firmware co-simulation.** Close a compiler round trip so compiled microcontroller programs can drive and sample simulated nets.
- **Vendor IC models in Proteus.** Primitive gates and interactive stimuli (`LOGICSTATE`, `LOGICPROBE`, `NOT`, `AND_2`–`NOR_3`) already bind built-in Proteus simulator primitives via `protean_export_adi`. Vendor 74HC packages (`74HC00`, `74HC74`, etc.) export full symbols and netlists via EDIF and require binding real Proteus device models (`MDF` / interface models) in Labcenter's libraries.
- **Reverse interchange.** Import OrCAD graphical EDIF or Proteus project/netlist files back into canonical `Design` JSON.

## Current model boundaries

- **Digital logic focus.** The four-valued evaluator (`0`, `1`, `X`, `Z`) models digital rails, interactive stimuli, combinational gates and clocked state machines. Analog or mixed-signal devices without a digital driver model (such as `NE555`) are explicitly reported as `unsupported-part` rather than guessed.
- **Discrete clocked sampling.** `simulateClocked` evaluates steady-state levels after each rising edge across a two-phase settle; it does not model gate propagation delays, setup/hold windows or sub-cycle glitches.
- **Generic land patterns.** Built-in PCB packages (`DIP-8/14/16`, `SOIC-8`, `SOT-23`, `0603`, `0805`, `THT-2`, `TO-92`) provide clean integer-tick geometry and plated drill sizes for DRC and routing; supplier-specific courtyard or paste-mask rules are left to downstream fabrication tools.
