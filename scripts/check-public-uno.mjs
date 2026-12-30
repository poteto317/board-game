import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'

const forbiddenStrings = [
  'banbiyori-uno-v1-',
  'uno-table',
  'uno-card-btn',
  'uno-dialog',
  'uno-summary',
  'uno-options',
  'uno-curtain',
  'uno-catch',
  'uno-call',
  'un-friend',
  'uno-cpu',
  'uno-learn',
  '.result-game.uno',
  '.record-view.uno',
  '.past-game.uno',
  'ワイルドドロー4',
  'UNO忘れ',
  'UNOの遊び方',
  'フレンド一覧を開くとUNOを終了します',
  'UNOはCPU戦と',
  'UNO宣言',
  'isUnconfirmedUnoResolved',
  // Class names of the card and cover art.
  'game-card uno',
  'cover uno'
]

const forbiddenRegexes = [
  // Minifiers also quote strings with backticks.
  /["'`]?uno["'`]?\s*:\s*["'`]UNO["'`]/,
  /["'`]?kind["'`]?\s*:\s*["'`]uno["'`]/
]

const scannableExt = new Set(['.js', '.mjs', '.css', '.html'])

export function decodeUnicodeEscapes(text) {
  return text.replace(/\\u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

export function findPublicUnoLeaks(text) {
  const variants = [['raw', text], ['decoded', decodeUnicodeEscapes(text)]]
  const hits = new Set()
  for (const [mode, body] of variants) {
    for (const marker of forbiddenStrings) {
      if (body.includes(marker)) hits.add(`${mode}:${marker}`)
    }
    for (const rx of forbiddenRegexes) {
      const m = body.match(rx)
      if (m) hits.add(`${mode}:${m[0]}`)
    }
  }
  return [...hits]
}

export function assertNoPublicUnoLeaksInText(text, label) {
  const hits = findPublicUnoLeaks(text)
  if (hits.length) {
    throw new Error(`Public UNO leak detected in ${label}: ${hits.join(', ')}`)
  }
}

function collectFiles(targetPath, out = []) {
  const stat = fs.statSync(targetPath)
  if (stat.isFile()) {
    out.push(targetPath)
    return out
  }
  if (!stat.isDirectory()) return out
  for (const entry of fs.readdirSync(targetPath, {withFileTypes: true})) {
    const full = path.join(targetPath, entry.name)
    if (entry.isDirectory()) collectFiles(full, out)
    else if (entry.isFile() && scannableExt.has(path.extname(entry.name).toLowerCase())) out.push(full)
  }
  return out
}

export function assertNoPublicUnoLeaksInPath(targetPath) {
  const files = collectFiles(targetPath)
  const leaks = []
  for (const file of files) {
    const hits = findPublicUnoLeaks(fs.readFileSync(file, 'utf8'))
    if (hits.length) leaks.push(`${file}: ${hits.join(', ')}`)
  }
  if (leaks.length) {
    throw new Error(`Public UNO leak detected:\n${leaks.join('\n')}`)
  }
  return files.length
}

function runCli() {
  const targets = process.argv.slice(2)
  if (!targets.length) {
    console.error('Usage: node scripts/check-public-uno.mjs <path>...')
    process.exit(1)
  }
  try {
    for (const target of targets) {
      assertNoPublicUnoLeaksInPath(target)
    }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runCli()
