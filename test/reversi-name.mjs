import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {games,titles} from '../lib/game.ts'

test('リバーシのゲームIDは維持し、インストール情報にも表示名を使う',async()=>{
  assert.ok(games.includes('reversi'))
  assert.equal(titles.reversi,'リバーシ')
  const manifest=JSON.parse(await readFile(new URL('../public/app.webmanifest',import.meta.url),'utf8'))
  assert.ok(manifest.description.includes(titles.reversi))
})
