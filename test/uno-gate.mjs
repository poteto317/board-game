import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import test from 'node:test'
import {actorFor} from '../lib/player/access.ts'
import {playerApi} from '../lib/player/api.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {validEntry} from '../lib/player/records.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomApi} from '../lib/rooms.ts'
import {isUnoEnabled} from '../lib/uno/enabled.ts'
import * as disabledServer from '../lib/uno/serverBridge.disabled.ts'
import {storage} from './room-db.mjs'

const root = process.cwd()
const origin = 'https://gate.example'

function runNode(code, envPatch = {}, cwd = root) {
  const env = {...process.env}
  delete env.BANBIYORI_ENABLE_UNO
  for (const [k, v] of Object.entries(envPatch)) {
    if (v === undefined) delete env[k]
    else env[k] = v
  }
  return spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', code], {
    cwd, env, encoding: 'utf8'
  })
}

async function setupActors(t) {
  const db = storage()
  t.after(() => db.close())
  const users = []
  for (const [k, name] of [['a', 'あおい'], ['b', 'かえで'], ['c', 'そら']]) {
    const user = {userId: 'gate-' + k}
    const actor = {...await actorFor(user), user}
    const headers = {origin, 'content-type': 'application/json', [profileHeader]: actor.tag}
    const req = new Request(origin + '/api/player', {method: 'POST', headers, body: JSON.stringify({op: 'start', name})})
    const res = await playerApi(req, db, user)
    assert.equal(res.status, 200)
    const {profile} = await res.json()
    users.push({...actor, profile})
  }
  async function post(actor, where, body, notify) {
    const headers = {origin, 'content-type': 'application/json'}
    if (actor) headers[profileHeader] = actor.tag
    const req = new Request(origin + '/api/' + where, {method: 'POST', headers, body: JSON.stringify(body)})
    return where === 'player' ? playerApi(req, db, actor?.user)
      : where === 'friends' ? friendsApi(req, db, actor?.user, notify)
        : roomApi(req, db, actor, notify)
  }
  const [a, b, c] = users
  assert.equal((await post(a, 'friends', {op: 'request', tag: b.tag})).status, 200)
  const listB = await (await post(b, 'friends', {op: 'list'})).json()
  const friendshipId = listB.contacts[0].id
  assert.equal((await post(b, 'friends', {op: 'accept', id: friendshipId})).status, 200)
  return {db, a, b, c, friendshipId, post}
}

test('BANBIYORI_ENABLE_UNOは厳密に"1"のみ有効（fail-closed境界）', () => {
  assert.equal(isUnoEnabled(), false, 'test/uno-gate.mjs must run in disabled mode')
  for (const val of [undefined, '0', 'false', 'true', ' 1 ', '1\n', ' 1', '1 ']) {
    const res = runNode(
      `import {isUnoEnabled} from './lib/uno/enabled.ts'; if (isUnoEnabled() !== false) process.exit(2);`,
      {BANBIYORI_ENABLE_UNO: val}
    )
    assert.equal(res.status, 0, `expected false for ${JSON.stringify(val)}: ${res.stderr}`)
  }
  const on = runNode(
    `import {isUnoEnabled} from './lib/uno/enabled.ts'; if (isUnoEnabled() !== true) process.exit(2);`,
    {BANBIYORI_ENABLE_UNO: '1'}
  )
  assert.equal(on.status, 0, on.stderr)
})

test('無効時・有効時の補助モジュール契約（roomKinds/guestCleanup/friendPanel/roomClient/roomResume）', () => {
  const id = 'a'.repeat(32)
  const off = runNode(`
    import assert from 'node:assert/strict'
    import {isEnabledRoomKind, roomKinds, roomTitles} from './lib/roomKinds.ts'
    import {guestRecordKey} from './lib/player/guestCleanup.ts'
    import {friendPanel} from './app/friendPanel.ts'
    import * as cb from './lib/uno/clientBridge.ts'
    import {activeBook, openBook} from './lib/player/book.ts'
    import {loadRoom, roomSummary, rememberRoom, keepUnoSeat, rejectUnoRematch, unoVotePending} from './lib/roomResume.ts'

    assert.equal(roomKinds.length, 14)
    assert.equal('uno' in roomTitles, false)
    assert.equal(isEnabledRoomKind('uno'), false)
    assert.equal(isEnabledRoomKind('chess'), true)
    assert.equal(isEnabledRoomKind('toString'), false)
    assert.equal(guestRecordKey('banbiyori-uno-v1-${id}'), false)
    assert.equal(guestRecordKey('banbiyori-result-v1-${id}'), true)
    assert.equal(friendPanel({panel: 'un-friend', selected: 'chess', goSize: 9}).open, false)
    assert.equal(cb.unoEnabledFlag, false)
    assert.equal('un' in cb.unoRequestFlag, false)
    assert.equal(cb.unoPanelKey('menu'), null)
    assert.equal(cb.isUnoGameKind('uno'), false)
    assert.equal(cb.unoScopeKind, null)

    const liveSeat = JSON.stringify({code:'123456',table:'${id}',expires:Date.now()+60000,game:{kind:'uno'}})
    const origFetch = globalThis.fetch
    globalThis.fetch = async () => new Response(JSON.stringify({saved:[true]}), {headers:{'content-type':'application/json'}})
    try {
      openBook({name:'あおい',tag:'0123456789'}, [{key:'banbiyori-seat-v1',value:liveSeat,revision:1}])
      const book = activeBook()
      assert.equal(loadRoom().resume, null)
      assert.equal(roomSummary(), null)
      assert.equal(roomSummary({code:'123456',table:'${id}',expires:Date.now()+60000,game:{kind:'uno'}}), null)
      assert.equal(book.read('banbiyori-seat-v1'), liveSeat)
      const unoLive = {un:1,code:'123456',table:'${id}',version:1,round:1,expires:Date.now()+60000,names:['a','b'],seat:0,paired:true,tick:false,votes:[],game:{kind:'uno'},options:{count:2,people:2,level:'normal'},token:'t'}
      assert.equal(rememberRoom(unoLive), false)
      assert.equal(book.read('banbiyori-seat-v1'), liveSeat)
      assert.equal(keepUnoSeat(unoLive), false)
      assert.equal(rejectUnoRematch(unoLive), false)
      assert.equal(unoVotePending(unoLive), false)
      book.close()
    } finally {
      globalThis.fetch = origFetch
    }
  `)
  assert.equal(off.status, 0, off.stderr || off.stdout)

  const offExpired = runNode(`
    import assert from 'node:assert/strict'
    import {activeBook, openBook} from './lib/player/book.ts'
    import {loadRoom, roomSummary} from './lib/roomResume.ts'
    const expSeat = JSON.stringify({code:'123456',table:'${id}',expires:1,game:{kind:'uno'}})
    const origFetch = globalThis.fetch
    globalThis.fetch = async () => new Response(JSON.stringify({saved:[true]}), {headers:{'content-type':'application/json'}})
    try {
      openBook({name:'あおい',tag:'0123456789'}, [{key:'banbiyori-seat-v1',value:expSeat,revision:1}])
      const book = activeBook()
      assert.equal(loadRoom().resume, null)
      assert.equal(roomSummary(), null)
      assert.equal(book.read('banbiyori-seat-v1'), expSeat)
      book.close()
    } finally {
      globalThis.fetch = origFetch
    }
  `)
  assert.equal(offExpired.status, 0, offExpired.stderr || offExpired.stdout)

  const on = runNode(`
    import assert from 'node:assert/strict'
    import {isEnabledRoomKind, roomKinds, roomTitles} from './lib/roomKinds.ts'
    import {guestRecordKey} from './lib/player/guestCleanup.ts'
    import {friendPanel} from './app/friendPanel.ts'
    import * as cb from './lib/uno/clientBridge.ts'
    import * as sb from './lib/uno/serverBridge.ts'

    assert.equal(roomKinds.length, 15)
    assert.equal(roomTitles.uno, 'UNO')
    assert.equal(isEnabledRoomKind('uno'), true)
    assert.equal(guestRecordKey('banbiyori-uno-v1-${id}'), true)
    assert.equal(friendPanel({panel: 'un-friend', selected: 'chess', goSize: 9}).kind, 'uno')
    assert.equal(cb.unoEnabledFlag, true)
    assert.equal(cb.unoRequestFlag.un, 1)
    assert.equal(cb.unoPanelKey('menu'), 'uno')
    assert.equal(cb.isUnoGameKind('uno'), true)
    assert.equal(cb.unoScopeKind, 'uno')
    assert.equal(sb.isUnoKindBlocked('uno'), false)
    assert.equal(sb.isUnoStateBlocked({un: 1}), false)
    assert.equal(sb.isUnoSeatAllowed('uno'), true)
  `, {BANBIYORI_ENABLE_UNO: '1'})
  assert.equal(on.status, 0, on.stderr || on.stdout)
})

test('serverBridge.disabled.ts単体の拒否契約', async () => {
  const row = {friendship: null, invitation: null, code: '123456', host: 'h', guest: null, state: '{}', revision: 0, expires: Date.now() + 10000}
  const cmd = {op: 'read', code: '123456', token: '', kind: 'uno', version: 0, action: {type: 'pass'}, un: 1}
  assert.equal(disabledServer.createUno(cmd, 'h'), null)
  assert.equal(disabledServer.joinUno({un: 1}, 'g', undefined, Date.now()), undefined)
  assert.equal(disabledServer.unoSnapshot(row, {un: 1}, 'h'), null)
  assert.equal(disabledServer.isUnoRecordKey('banbiyori-uno-v1-' + 'a'.repeat(32)), false)
  assert.equal(disabledServer.validUnoRecordEntry({key: 'banbiyori-uno-v1-' + 'a'.repeat(32), value: '{}', revision: 0}), false)
  assert.equal(disabledServer.isUnoKindBlocked('uno'), true)
  assert.equal(disabledServer.isUnoKindBlocked('chess'), false)
  assert.equal(disabledServer.isUnoSeatAllowed('uno'), false)
  assert.equal(disabledServer.isUnoStateBlocked({un: 1}), true)
  assert.equal(disabledServer.isUnoStateBlocked({game: {kind: 'chess'}}), false)
  assert.equal(disabledServer.unoHasCreateVersion(cmd), false)
  assert.equal(disabledServer.unoHasRoomVersion(cmd), false)
  assert.match(disabledServer.unoOngoingFilter(), /<>'uno'/)
  assert.match(disabledServer.unoOngoingFilter(), /IS NULL/)
  const res = await disabledServer.unoRequest(null, row, {un: 1}, cmd, 'h', undefined, Date.now())
  assert.equal(res.status, 404)
  assert.match(res.headers.get('cache-control') ?? '', /no-store/)
  assert.deepEqual(await res.json(), {error: 'missing', message: 'この部屋は見つからないか、有効期限が切れています。'})
})

test('無効時のAPI奥層拒否・不存在応答との一致・active.ts共存・validEntry拒否', async t => {
  const {db, a, b, c, friendshipId, post} = await setupActors(t)
  const calls = []
  const notify = (...args) => calls.push(args)
  const now = Date.now()
  const tableId = 'b'.repeat(32)
  const inviteId = '11111111-1111-4111-8111-111111111111'
  const chessInviteId = '22222222-2222-4222-8222-222222222222'

  for (const extra of [{}, {un: 1}]) {
    const cr = await post(a, 'room', {op: 'create', kind: 'uno', count: 2, people: 2, level: 'normal', ...extra}, notify)
    assert.equal(cr.status, 400)
    assert.equal((await cr.json()).error, 'invalid')
    const inv = await post(a, 'room', {op: 'invite', friendId: friendshipId, kind: 'uno', count: 2, people: 2, level: 'normal', ...extra}, notify)
    assert.equal(inv.status, 400)
    assert.equal((await inv.json()).error, 'invalid')
  }
  assert.equal((await db.prepare('SELECT COUNT(*) AS c FROM rooms').first()).c, 0)
  assert.equal(calls.length, 0)

  const unoState = {
    un: 1, table: tableId, resultId: 'c'.repeat(32), game: {kind: 'uno'}, round: 1, votes: [], retired: {},
    hostPlayer: a.profile, invited: b.profile, participants: [{id: 'member:' + a.owner, name: a.profile.name}],
    options: {count: 2, people: 2, level: 'normal'}
  }
  await db.prepare('INSERT INTO rooms (code,host,state,revision,expires,friendship,invitation) VALUES (?,?,?,0,?,?,?)')
    .bind('111111', 'member:' + a.owner, JSON.stringify(unoState), now + 200000, friendshipId, inviteId).run()

  for (const op of ['acceptInvite', 'openInvite', 'cancelInvite', 'declineInvite']) {
    const missingRes = await post(a, 'room', {op, inviteId: '33333333-3333-4333-8333-333333333333', un: 1})
    const missingBody = await missingRes.json()
    const missingCC = missingRes.headers.get('cache-control')
    assert.equal(missingRes.status, 404)
    for (const [actor, extra] of [[a, {}], [b, {}], [c, {un: 1}]]) {
      const res = await post(actor, 'room', {op, inviteId, ...extra})
      assert.equal(res.status, 404, op)
      assert.equal(res.headers.get('cache-control'), missingCC, op)
      assert.deepEqual(await res.json(), missingBody, op)
    }
  }

  const missingCodeRes = await post(a, 'room', {op: 'read', code: '999999', un: 1})
  const missingCodeBody = await missingCodeRes.json()
  const missingCodeCC = missingCodeRes.headers.get('cache-control')
  assert.equal(missingCodeRes.status, 404)
  for (const op of ['read', 'join', 'move', 'resign', 'next', 'tick', 'cancel']) {
    for (const [actor, extra] of [[a, {}], [a, {un: 1}], [c, {un: 1}]]) {
      const res = await post(actor, 'room', {op, code: '111111', table: tableId, version: 0, ...extra})
      assert.equal(res.status, 404, op)
      assert.equal(res.headers.get('cache-control'), missingCodeCC, op)
      assert.deepEqual(await res.json(), missingCodeBody, op)
    }
  }

  const chessState = {
    hostPlayer: a.profile, invited: b.profile, game: {kind: 'chess'}, hostSide: 0, rematch: [], round: 1
  }
  await db.prepare('INSERT INTO rooms (code,host,state,revision,expires,friendship,invitation) VALUES (?,?,?,0,?,?,?)')
    .bind('222222', 'member:' + a.owner, JSON.stringify(chessState), now + 100000, friendshipId, chessInviteId).run()
  const listA = await (await post(a, 'friends', {op: 'list'})).json()
  assert.equal(listA.contacts[0].invite?.kind, 'chess')
  assert.equal((await db.prepare('SELECT COUNT(*) AS c FROM rooms WHERE code=?').bind('111111').first()).c, 1)

  await db.prepare('DELETE FROM rooms WHERE code=?').bind('222222').run()
  const newChess = await post(a, 'room', {op: 'invite', friendId: friendshipId, kind: 'chess', edition: 2})
  assert.equal(newChess.status, 200)
  const createdChess = await newChess.json()
  const joinedChess = await post(b, 'room', {op: 'acceptInvite', inviteId: createdChess.invitation.id, edition: 2})
  assert.equal(joinedChess.status, 200)
  const resigned = await post(a, 'room', {op: 'resign', code: createdChess.code, version: 1})
  assert.equal(resigned.status, 200)
  const rem1 = await post(a, 'room', {op: 'rematch', code: createdChess.code, version: 2})
  assert.equal(rem1.status, 200)
  const rem2 = await post(b, 'room', {op: 'rematch', code: createdChess.code, version: 3})
  assert.equal(rem2.status, 200)
  assert.equal((await rem2.json()).round, 2)

  const rid = 'd'.repeat(32)
  const validUnoRow = JSON.stringify({id: rid, at: 1000, mode: 'cpu', count: 2, level: 'normal', place: 1, score: 10, result: 'win', quit: false})
  assert.equal(validEntry({key: 'banbiyori-uno-v1-' + rid, value: validUnoRow, revision: 0}), false)
  const validUnoSeat = JSON.stringify({code: '123456', table: tableId, expires: now + 60000, game: {kind: 'uno'}})
  assert.equal(validEntry({key: 'banbiyori-seat-v1', value: validUnoSeat, revision: 0}), false)
})
