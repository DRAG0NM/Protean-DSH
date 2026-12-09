#!/usr/bin/env node
/**
 * Check every README against the engine and the repository.
 *
 * The six language pages are mirrors, so they must all name the same tools:
 * exactly the names in `createToolSpecs()`, with no invented `protean_*`
 * spelling. Every relative link and image in them must also resolve to a file
 * that exists in the checkout, and the folded tool reference must keep the
 * blank line after `<summary>` that GitHub needs to render Markdown inside it.
 *
 * Run `npm run build` first: the tool list is imported from `dist`.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { TOOL_NAMES } from '../dist/tools.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pages = readdirSync(root)
  .filter((name) => name === 'README.md' || /^README\.[a-z]{2}(-[A-Z]{2})?\.md$/.test(name))
  .sort()

const expected = new Set(TOOL_NAMES)
const failures = []
const source = readFileSync(join(root, 'README.md'), 'utf8')

/** Tool rows in the order the complete reference lists them. */
function toolOrder(text) {
  return [...text.matchAll(/\|\s*`(protean_[a-z0-9_]+)`\s*\|/g)].map((match) => match[1])
}

/** Every image source, including badges, in document order. */
function imageSources(text) {
  return [...text.matchAll(/\bsrc=["']([^"']+)["']/g)].map((match) => match[1])
}

/** Relative link targets in Markdown and in raw HTML. */
function linkedPaths(text) {
  const targets = new Set()
  const patterns = [
    /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
    /\b(?:src|href)=["']([^"']+)["']/g,
  ]
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const target = match[1]
      if (/^(?:[a-z]+:|#)/i.test(target)) continue
      const path = target.split('#')[0].split('?')[0]
      if (path) targets.add(path)
    }
  }
  return targets
}

const sourceOrder = toolOrder(source)
const sourceImages = imageSources(source)
const sourceLinks = linkedPaths(source)
const sourceHeadings = (source.match(/^#{1,3} .*$/gm) ?? []).length

for (const page of pages) {
  const text = readFileSync(join(root, page), 'utf8')
  const issues = []

  const found = new Set(text.match(/\bprotean_[a-z0-9_]+\b/g) ?? [])
  const missing = [...expected].filter((name) => !found.has(name)).sort()
  const extra = [...found].filter((name) => !expected.has(name)).sort()
  if (missing.length) issues.push(`missing tools: ${missing.join(', ')}`)
  if (extra.length) issues.push(`unknown tools: ${extra.join(', ')}`)

  const order = toolOrder(text)
  if (order.join() !== sourceOrder.join()) {
    issues.push('tool reference rows are not in README.md order')
  }

  const images = imageSources(text)
  if (images.join('\n') !== sourceImages.join('\n')) {
    issues.push('image and badge sources differ from README.md')
  }

  const links = linkedPaths(text)
  const missingFiles = [...links].filter((path) => !existsSync(join(root, path))).sort()
  if (missingFiles.length) issues.push(`missing files: ${missingFiles.join(', ')}`)
  const linkDiff = [...links]
    .filter((path) => !/^README(\.[a-z]{2}(-[A-Z]{2})?)?\.md$/.test(path) && !sourceLinks.has(path))
  const sourceDiff = [...sourceLinks]
    .filter((path) => !/^README(\.[a-z]{2}(-[A-Z]{2})?)?\.md$/.test(path) && !links.has(path))
  if (linkDiff.length) issues.push(`links absent from README.md: ${linkDiff.join(', ')}`)
  if (sourceDiff.length) issues.push(`README.md links missing here: ${sourceDiff.join(', ')}`)

  const headings = (text.match(/^#{1,3} .*$/gm) ?? []).length
  if (headings !== sourceHeadings) {
    issues.push(`expected ${sourceHeadings} headings, found ${headings}`)
  }

  if (!/<summary>[^<\n]*\b42\b[^<\n]*<\/summary>\n\n/.test(text)) {
    issues.push('tool reference needs a summary that names the 42 tools and a blank line after <summary>')
  }
  const badgeCount = (text.match(/labelColor=09130f/g) ?? []).length
  if (badgeCount !== 5) issues.push(`expected 5 A1 badges, found ${badgeCount}`)

  if (issues.length) {
    failures.push({ page, issues })
    console.log(`FAIL ${page}`)
    for (const issue of issues) console.log(`  - ${issue}`)
  } else {
    console.log(`ok   ${page} — 42 tools, ${links.size} links, 5 badges`)
  }
}

if (failures.length) {
  console.error(`\n${failures.length} of ${pages.length} README page(s) failed`)
  process.exitCode = 1
} else {
  console.log(`\nall ${pages.length} README pages match the engine's ${TOOL_NAMES.length} tools`)
}
