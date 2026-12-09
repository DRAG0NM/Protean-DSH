#!/usr/bin/env node
/**
 * Verify the published artefact before it ships.
 *
 * The unit tests run against `src` and the smoke test against `dist`, but
 * neither of them sees the list of files npm would actually upload. This
 * script asks `npm pack --dry-run --json` for that list and checks two things:
 * every entry a buyer needs is present, and nothing from the repository's
 * source, tests, tooling or scratch state leaks into the package.
 *
 * `dist/` must already be built (`npm run build`, or the build step inside
 * `npm run check`); `npm pack` runs the package's own `prepare` script, so a
 * stale or missing build shows up as missing `dist/` entries here.
 */

import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/** Files a consumer of the package needs. */
const REQUIRED = [
  'dist/plugin.js',
  'dist/engine/index.js',
  'bin/protean-mcp.js',
  'cordis.patch.yml',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
  'README.md',
  'README.de.md',
  'README.fr.md',
  'README.ja.md',
  'README.zh-CN.md',
  'README.zh-TW.md',
  'docs/images/banner.svg',
  'docs/images/icon.svg',
  'docs/images/proteus-majority.png',
]

/** Paths that must never be packed, with a label for the report. */
const FORBIDDEN = [
  { label: 'a source file', matches: (file) => file === 'src' || file.startsWith('src/') },
  { label: 'a test file', matches: (file) => file.includes('.test.') },
  { label: 'a build script', matches: (file) => file.startsWith('scripts/') },
  { label: 'an example', matches: (file) => file.startsWith('examples/') },
  { label: 'a showcase image', matches: (file) => /^docs\/images\/showcase\//.test(file) },
  { label: 'a social preview image', matches: (file) => /^docs\/images\/social-preview\.png$/.test(file) },
  { label: 'scratch state', matches: (file) => file.startsWith('.tmp/') },
  { label: 'npm cache state', matches: (file) => file.startsWith('.npm-cache/') },
  { label: 'a packed artefact', matches: (file) => file.endsWith('.tgz') },
]

/** Print the packed paths, or exit 1 when npm did not answer with JSON. */
function packedPaths() {
  // Windows cannot execute npm.cmd directly, so go through cmd.exe; elsewhere
  // npm is a real executable and needs no shell.
  const windows = process.platform === 'win32'
  const command = windows ? (process.env.ComSpec ?? 'cmd.exe') : 'npm'
  const args = windows ? ['/d', '/s', '/c', 'npm.cmd pack --dry-run --json'] : ['pack', '--dry-run', '--json']
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  })
  if (result.error) {
    process.stderr.write(`could not run ${command} pack: ${result.error.message}\n`)
    process.exitCode = 1
    return null
  }
  const stdout = result.stdout ?? ''
  const start = stdout.indexOf('[')
  const end = stdout.lastIndexOf(']')
  if (start < 0 || end <= start) {
    process.stderr.write(
      `npm pack --dry-run --json printed no JSON (exit ${result.status ?? 'signal'}):\n${stdout}\n${result.stderr ?? ''}`,
    )
    process.exitCode = 1
    return null
  }
  let report
  try {
    report = JSON.parse(stdout.slice(start, end + 1))
  } catch (error) {
    process.stderr.write(`could not parse npm pack output: ${error.message}\n${stdout}\n`)
    process.exitCode = 1
    return null
  }
  const entry = Array.isArray(report) ? report[0] : undefined
  if (!entry || !Array.isArray(entry.files)) {
    process.stderr.write(`npm pack JSON has no files array:\n${stdout}\n`)
    process.exitCode = 1
    return null
  }
  if (result.status !== 0) {
    process.stderr.write(`npm pack exited with ${result.status}:\n${result.stderr ?? ''}`)
    process.exitCode = 1
    return null
  }
  return entry.files.map((file) => file.path)
}

const paths = packedPaths()
if (paths !== null) {
  const packed = new Set(paths)
  const missing = REQUIRED.filter((required) => !packed.has(required))
  const violations = []
  for (const file of paths) {
    for (const rule of FORBIDDEN) {
      if (rule.matches(file)) violations.push(`forbidden ${file} (${rule.label})`)
    }
  }

  if (missing.length > 0 || violations.length > 0) {
    for (const file of missing) process.stderr.write(`missing   ${file}\n`)
    for (const line of violations) process.stderr.write(`${line}\n`)
    process.stderr.write(`\n${missing.length} required file(s) missing, ${violations.length} forbidden path(s) packed\n`)
    process.exitCode = 1
  } else {
    process.stdout.write(`packed ${paths.length} file(s)\n`)
    for (const required of REQUIRED) process.stdout.write(`  ${required}\n`)
  }
}
