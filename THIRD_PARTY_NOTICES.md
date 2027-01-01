# Third-party notices

Protean is MIT licensed (see [LICENSE](LICENSE)). This file lists the software it
depends on and the terms that apply.

## Runtime

The package ships no runtime dependencies. `dist/` is plain JavaScript whose only
imports are Node built-ins and the Harness packages listed below.

## Harness packages (peer dependencies)

These are supplied by the running DeepSeek Harness, not installed by Protean. They
are declared as `peerDependencies` so the package resolves to the copy the Harness
already loaded.

| Package | Version | License |
|---|---|---|
| `@deepseek-ai/dsh-tools` | 0.2.2-rc.5 \|\| 0.3.0-rc.4 \|\| 0.4.0-rc.2 | MIT |
| `@deepseek-ai/cordis` | ~4.1.0 \|\| ~4.2.1 \|\| ~4.3.0 | MIT |

Type definitions for the small surface Protean uses live in
[`src/dsh-tools.d.ts`](src/dsh-tools.d.ts), verified against DeepSeek Harness
0.2.2-rc.5, 0.3.0-rc.4, and 0.4.0-rc.2, rather than being taken from an installed copy of those packages.

## Development

| Package | Version | License | Used for |
|---|---|---|---|
| `typescript` | ^5.9.0 | Apache-2.0 | Type checking and the `dist` build |
| `@types/node` | ^24.0.0 | MIT | Node type definitions |

## Trademarks

Proteus and Keil are products of their respective owners. Protean is an
independent project and is not affiliated with, endorsed by, or sponsored by
Labcenter Electronics, Arm, or Keil. No vendor library or commercial resource is
distributed with this repository.
