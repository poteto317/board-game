import fs from 'node:fs'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { assertNoPublicUnoLeaksInText } from './check-public-uno.mjs'
import { buildShellHtml } from './shell.mjs'

export function standaloneFile(manifest, includeUno = false) {
  const version = manifest.match(/android:versionName="(\d+\.\d+\.\d+)"/)?.[1]
  assert.ok(version, 'Expected a three-part Android version')
  return 'outputs/board-game-' + version.replaceAll('.', '-') + (includeUno === true ? '-uno' : '') + '.html'
}

async function loadBaseHtml(includeUno) {
  if (includeUno) {
    return (await buildShellHtml({ includeUno: true })).html
  }
  // Check offline.html BEFORE reading covers/assets so polluted public output fails loudly, not with ENOENT.
  const html = fs.readFileSync('public/offline.html', 'utf8')
  assertNoPublicUnoLeaksInText(html, 'public/offline.html')
  return html
}

async function generate(includeUno) {
  const read = name => fs.readFileSync('public/' + name)
  let html = await loadBaseHtml(includeUno)
  const data = (name, type) => 'data:' + type + ';base64,' + read(name).toString('base64')
  const games = ['reversi', 'gomoku', 'chess', 'shogi', 'go']
  const covers = Object.fromEntries(games.map(name => [name, data(name + '.webp', 'image/webp')]))
  const prelude = []
  const pictures = ['jigsaw-reef.webp', 'jigsaw-garden.webp', 'jigsaw-train.webp']
  for (const name of pictures) {
    const url = JSON.stringify('/' + name)
    assert.ok(html.includes(url), 'Missing ' + name + ' in offline.html. Run node scripts/shell.mjs first.')
    html = html.replaceAll(url, JSON.stringify(data(name, 'image/webp')))
  }
  prelude.push('const localGameCovers=' + JSON.stringify(covers))
  for (const name of ['cpu', 'review', 'hint']) {
    const file = name + '-v1.js'
    const prefix = 'new Worker("/' + file + '"'
    assert.equal(html.split(prefix).length, 2)
    prelude.push('const localGame' + name + '=URL.createObjectURL(new Blob([Uint8Array.from(atob("' + read(file).toString('base64') + '"),c=>c.charCodeAt(0))],{type:"text/javascript"}))')
    html = html.replace(prefix, 'new Worker(localGame' + name)
  }
  assert.equal(html.split('.webp').length, 2)
  html = html.replace(/src:"\/"\+(\w+)\+"\.webp"/, 'src:localGameCovers[$1]')
    .replaceAll('"/favicon.svg"', '"' + data('favicon.svg', 'image/svg+xml') + '"')
    .replace(/<link rel="manifest".*?apple.png">/, '')
    .replace('fetch("/licenses.txt")', 'fetch("' + data('licenses.txt', 'text/plain;charset=utf-8') + '")')
    .replace('"serviceWorker"in navigator&&navigator.serviceWorker.register', 'false&&navigator.serviceWorker.register')
    .replace('<style>', '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' blob:; worker-src blob:; img-src data: blob:; style-src \'unsafe-inline\'; connect-src data:; media-src blob: data:"><style>')
    .replace('</style>', '.join-section,.mode.online,.mode-friend,.get-app,.player-button,.friends-open,.friend-news{display:none!important}.lobby:after{content:"オフライン版　・　ゲストの対局と練習の記録は保存されません";display:block;color:#aaaac2;text-align:center;font-size:.84rem;padding:1.5rem 0}</style>')
    .replace('<script>', '<script>' + prelude.join(';\n') + ';\n')
  assert(!html.includes('.webp') && html.includes('src:localGameCovers['))
  fs.mkdirSync('outputs', { recursive: true })
  const output = standaloneFile(fs.readFileSync('android/AndroidManifest.xml', 'utf8'), includeUno)
  fs.writeFileSync(output, html)
  console.log(output, 'with 5 game covers and 3 puzzles', Buffer.byteLength(html), 'bytes')
}

async function runCli() {
  if (process.argv.length > 2) {
    console.error('Unknown arguments: ' + process.argv.slice(2).join(' '))
    process.exit(1)
  }
  await generate(process.env.BANBIYORI_ENABLE_UNO === '1')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runCli()
}
