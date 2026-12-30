import assert from 'node:assert/strict'
import {execFileSync, spawnSync} from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {pathToFileURL} from 'node:url'
import {assertNoPublicUnoLeaksInPath, assertNoPublicUnoLeaksInText, decodeUnicodeEscapes} from '../scripts/check-public-uno.mjs'
import {standaloneFile} from '../scripts/standalone.mjs'

function readZipAssets(apkPath) {
  const ps = [
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:GATE_APK)',
    'try {',
    '  $out = @{}',
    '  foreach ($e in $zip.Entries) {',
    '    if ($e.FullName -match "^assets/.*\\.(js|css|html)$") {',
    '      $sr = [System.IO.StreamReader]::new($e.Open(), [System.Text.Encoding]::UTF8)',
    '      try { $out[$e.FullName] = $sr.ReadToEnd() } finally { $sr.Dispose() }',
    '    }',
    '  }',
    '  $out | ConvertTo-Json -Compress -Depth 2',
    '} finally { $zip.Dispose() }'
  ].join('\n')
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], {
    env: {...process.env, GATE_APK: path.resolve(apkPath)},
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024
  })
  return JSON.parse(raw)
}

test('shell.mjs / standalone.mjs / build-verified.sh の境界拒否', () => {
  const before = fs.readFileSync('public/offline.html')
  for (const val of [undefined, '0', '1\n', ' 1 ']) {
    const env = {...process.env}
    delete env.BANBIYORI_ENABLE_UNO
    if (val !== undefined) env.BANBIYORI_ENABLE_UNO = val
    const res = spawnSync(process.execPath, ['scripts/shell.mjs', '--private-out', 'work/nope-uno.html'], {
      env,
      encoding: 'utf8'
    })
    assert.notEqual(res.status, 0, `shell.mjs must reject ${JSON.stringify(val)}`)
  }
  for (const badPath of ['public', 'public/offline.html', 'public/..foo.html']) {
    const res = spawnSync(process.execPath, ['scripts/shell.mjs', '--private-out', badPath], {
      env: {...process.env, BANBIYORI_ENABLE_UNO: '1'},
      encoding: 'utf8'
    })
    assert.notEqual(res.status, 0, `shell.mjs must reject ${badPath}`)
  }
  assert.ok(before.equals(fs.readFileSync('public/offline.html')))

  const cleanEnv = {...process.env}
  delete cleanEnv.BANBIYORI_ENABLE_UNO
  const unknownArg = spawnSync(process.execPath, ['scripts/standalone.mjs', '--include-uno'], {
    env: cleanEnv,
    encoding: 'utf8'
  })
  assert.notEqual(unknownArg.status, 0)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uno-gate-'))
  try {
    fs.mkdirSync(path.join(tmp, 'public'), {recursive: true})
    fs.writeFileSync(path.join(tmp, 'public/offline.html'), '<html>uno-table</html>')
    const polluted = spawnSync(process.execPath, [path.resolve('scripts/standalone.mjs')], {
      cwd: tmp,
      env: {...process.env, BANBIYORI_ENABLE_UNO: '0'},
      encoding: 'utf8'
    })
    assert.notEqual(polluted.status, 0)
    assert.match(polluted.stderr, /Public UNO leak detected/)
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true})
  }

  const bash = 'C:\\Program Files\\Git\\bin\\bash.exe'
  if (fs.existsSync(bash)) {
    const bv = spawnSync(bash, ['scripts/build-verified.sh'], {
      env: {...process.env, BANBIYORI_ENABLE_UNO: '1'},
      encoding: 'utf8'
    })
    assert.notEqual(bv.status, 0)
    assert.match(bv.stderr, /forbidden for public builds/)
  }
})

test('公開配布物にUNO禁止マーカー0件、個人用配布物にUNO含有', () => {
  const manifest = fs.readFileSync('android/AndroidManifest.xml', 'utf8')
  const publicHtml = standaloneFile(manifest, false)
  const privateHtml = standaloneFile(manifest, true)
  const version = manifest.match(/android:versionName="(\d+\.\d+\.\d+)"/)[1].replaceAll('.', '-')
  const publicApk = 'outputs/board-game-' + version + '.apk'
  const privateApk = 'outputs/board-game-' + version + '-uno.apk'

  assertNoPublicUnoLeaksInPath('public/offline.html')
  assertNoPublicUnoLeaksInPath('public/sw.js')
  assertNoPublicUnoLeaksInPath('dist/client')
  assertNoPublicUnoLeaksInPath('dist/server')
  assertNoPublicUnoLeaksInPath(publicHtml)

  const pubZip = readZipAssets(publicApk)
  const pubEntries = Object.entries(pubZip)
  assert.ok(pubEntries.length > 0)
  for (const [name, content] of pubEntries) {
    assertNoPublicUnoLeaksInText(content, `${publicApk}!${name}`)
  }

  const privHtmlDecoded = decodeUnicodeEscapes(fs.readFileSync(privateHtml, 'utf8'))
  const privZip = readZipAssets(privateApk)
  const privApkDecoded = decodeUnicodeEscapes(privZip['assets/offline.html'] ?? '')
  for (const [label, body] of [[privateHtml, privHtmlDecoded], [privateApk + '!assets/offline.html', privApkDecoded]]) {
    for (const marker of ['UNO', 'uno-table', 'banbiyori-uno-v1-']) {
      assert.ok(body.includes(marker), `${label} missing ${marker}`)
    }
  }
  assert.ok(pathToFileURL(publicHtml).href.endsWith('.html'))
})
