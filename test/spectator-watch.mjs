import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,firstStart} from '../lib/mahjong/model.ts'
import {tiles} from '../lib/mahjong/tiles.ts'
import {choices} from '../lib/mahjong/actions.ts'
import {apply} from '../lib/mahjong/round.ts'
import {act,board,full,play,set} from './daifugo-fixture.mjs'
import {watchRoom} from '../lib/spectate/watch.ts'
import {rank} from '../lib/daifugo/cards.ts'
import {publicRoomTitles} from '../lib/roomKinds.ts'
import {setup,table} from './spectator-tools.mjs'

const wrong='f'.repeat(32)
async function start({send,join},h){
  const g=await join(h)
  const {kind}=h.game
  if(kind==='tag'){
    const ready=await send(1,'tag',{...table(g),generation:g.generation,move:{type:'ready',ready:true}})
    assert.equal(ready.status,200)
    const begun=await send(0,'tag',{...table(ready),generation:h.generation,move:{type:'start'}})
    assert.equal(begun.status,200)
  }
  if(kind==='hockey'||kind==='speed'){
    for(const [who,r] of [h,g].entries()){
      const move={type:'ready',round:1,...kind==='hockey'?{run:0}:{generation:r.generation}}
      assert.equal((await send(who,kind==='speed'?'speed':'rink',{...table(r),move})).status,200)
    }
  }
  return g
}

test('未許可、同意待ち、拒否、取消、停止、旧リンク、失効、非公開の拒否は存在しない部屋と同じ',async t=>{
  const {db,send,create,join,watch,control,change}=setup(t)
  const denied=await watch(wrong)
  assert.equal(denied.status,404)
  const h=await create()
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  const g=await join(h)
  const pending=await change(0,h,'enable')
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  assert.deepEqual(await watch(pending.stamp),denied)
  await change(1,g,'decline')
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  await change(0,h,'enable')
  await change(0,h,'disable')
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  await change(0,h,'enable')
  await change(1,g,'allow')
  const {access}=await control(0,h)
  assert.equal((await watch(access)).status,200)
  assert.deepEqual(await watch(wrong),denied)
  assert.deepEqual(await watch(''),denied)
  assert.deepEqual(await watch(null),denied)
  for(const op of ['read','move','join','audience','rematch','resign','cancel']){
    assert.equal((await send(null,op,{code:h.code,token:access,access})).status,400,op)
  }
  await change(0,h,'disable')
  assert.deepEqual(await watch(access),denied)
  await change(0,h,'enable')
  await change(1,h,'allow')
  const renewed=(await control(0,h)).access
  assert.notEqual(renewed,access)
  assert.deepEqual(await watch(access),denied)
  await db.prepare("UPDATE rooms SET state=json_set(state,'$.un',1) WHERE code=?").bind(h.code).run()
  assert.deepEqual(await watch(renewed),denied)
  assert.equal((await control(0,h)).status,404)
  await db.prepare("UPDATE rooms SET expires=1,state=json_remove(state,'$.un') WHERE code=?").bind(h.code).run()
  assert.deepEqual(await watch(renewed),denied)
})

test('フレンド専用は観戦リンク必須。鍵から対戦の招待やプロフィールには辿れない',async t=>{
  const {friends,send,watch,change,control}=setup(t)
  const {a,b,id}=await friends()
  const h=await send(a,'invite',{friendId:id,kind:'reversi'})
  const inviteId=h.invitation.id
  const {access}=await change(a,h,'enable')
  const denied=await watch(wrong)
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  assert.deepEqual(await watch(inviteId),denied)
  assert.equal((await watch(access)).view.kind,'waiting')
  const g=await send(b,'acceptInvite',{inviteId})
  assert.equal((await control(b,g)).host,false)
  const active=await watch(access)
  assert.equal(active.view.kind,'reversi')
  for(const value of [a.tag,b.tag,'プレイヤー',a.owner,b.owner,inviteId,id])assert.ok(!JSON.stringify(active).includes(value))
  assert.deepEqual(await send(null,'watch',{code:h.code}),denied)
  assert.equal((await send(3,'join',{code:h.code,access})).status,403)
  await change(a,h,'disable')
  assert.deepEqual(await watch(access),denied)
})

test('全ての部屋で観戦リンクの鍵だけが有効。部屋番号、座席、申請IDは認可しない',async t=>{
  const f=setup(t)
  const h=await f.create()
  const {access,stamp}=await f.change(0,h,'enable')
  const valid=await f.watch(access)
  assert.equal(valid.status,200)
  const missing=await f.watch(wrong)
  assert.equal(missing.status,404)
  assert.deepEqual(await f.send(null,'watch',{code:h.code}),missing)
  assert.deepEqual(await f.send(0,'watch',{code:h.code}),missing)
  for(const value of [h.code,h.watchId,stamp,'A'+access.slice(1),null,'',[],{access}])
    assert.deepEqual(await f.watch(value),missing)
  assert.deepEqual(Object.keys(valid).sort(),['round','status','view'])
  assert.ok(!JSON.stringify(valid).includes(access))
})

for(const kind of Object.keys(publicRoomTitles))test(kind+' は待機時に配札・配置を隠し、開始したら公開項目だけを返して部屋を変更しない',async t=>{
  const f=setup(t)
  const h=await f.create(kind)
  const {access}=await f.change(0,h,'enable')
  const waiting=await f.watch(access)
  assert.equal(waiting.status,200,kind)
  assert.deepEqual(waiting.view,{kind:'waiting',game:kind})
  const g=await start(f,h)
  const saved=await f.row(h)
  const active=await f.watch(access)
  assert.equal(active.status,200)
  assert.equal((await f.send(null,'watch',{code:h.code})).status,404)
  assert.deepEqual(Object.keys(active).sort(),['round','status','view'])
  assert.equal(active.round,1)
  const v=active.view
  assert.equal(v.kind,kind)
  const raw=JSON.stringify(v)
  for(const key of ['name','profile','tag','table','identity','seatKey','generation','ack','token','access','code','invitation','input','participants','members','gameId','host','guest','hidden','deck','packs','reserved','seed','tape','queue','ownerId','wall','tiles','draw','ura','own','ask','answers','trades','log','historyId','beforeDraw','shown','lineId','offers','handCards']){
    assert.ok(!raw.includes('"'+key+'":'),key)
  }
  for(const secret of [saved.host,saved.guest,h.table??h.watchId,g.generation,h.generation,access]){
    if(secret)assert.ok(!raw.includes(secret))
  }
  switch(kind){
    case 'mahjong':
      assert.deepEqual(v.points,[25000,25000,25000,25000])
      assert.equal(v.seats.length,4)
      assert.equal(v.indicators.length,1)
      assert.ok(v.seats.every(s=>s.river.length===0&&!s.tiles))
      break
    case 'daifugo':assert.deepEqual(v.seats.map(s=>s.count),g.view.counts);assert.ok(!v.hands&&!v.hand);break
    case 'poker':assert.deepEqual(v.board,[]);assert.equal(v.stack.length,4);assert.ok(!v.hands&&!v.hand);break
    case 'memory':assert.deepEqual(v.board.cards,Array(24).fill(null));break
    case 'speed':assert.equal(v.board,null);assert.equal(v.phase,'countdown');break
    case 'billiards':assert.equal(v.board.balls.length,16);break
    case 'bowling':assert.equal(v.board.pins.length,10);break
    case 'hockey':assert.deepEqual(v.score,[0,0]);assert.equal(v.field.pads.length,2);break
    case 'tag':assert.equal(v.board.runners.length,2);break
    default:assert.deepEqual(v.board.cells,g.game.cells);assert.equal(v.board.ply,0)
  }
  assert.deepEqual(await f.row(h),saved)
  assert.equal((await f.change(0,h,'disable')).phase,'off')
  assert.equal((await f.watch(access)).status,404)
  const pending=await f.change(0,h,'enable')
  assert.equal(pending.phase,'pending')
  assert.equal((await f.send(null,'watch',{code:h.code})).status,404)
  assert.equal((await f.change(1,g,'allow',pending)).phase,'on')
  assert.equal((await f.watch((await f.control(0,h)).access)).status,200)
})

test('神経衰弱では表にした1枚だけが見える。観戦に参加者として操作する権限はない',async t=>{
  const f=setup(t)
  const h=await f.create('memory')
  const {access}=await f.change(0,h,'enable')
  const g=await f.join(h)
  const moved=await f.send(0,'move',{...table(g),move:3})
  assert.equal(moved.status,200)
  const before=await f.row(h)
  assert.equal((await f.send(4,'move',{...table(moved),access,move:5})).status,403)
  const {view}=await f.watch(access)
  assert.deepEqual(view.board.cards.filter(c=>c!==null),[moved.board.cards[3]])
  assert.deepEqual(await f.row(h),before)
})

test('スピードの配札は開始前投了・カウントダウン中の投了で非公開。開始時刻を過ぎた後も変わらない',async t=>{
  for(const countdown of [true,false]){
    const f=setup(t)
    const h=await f.create('speed')
    const g=countdown?await start(f,h):await f.join(h)
    const quit=await f.send(1,'speed',{...table(g),move:{type:'quit',round:1,generation:g.generation}})
    assert.equal(quit.status,200)
    const pending=await f.change(0,h,'enable')
    assert.equal(pending.phase,'pending')
    await f.change(1,g,'allow',pending)
    const {access}=await f.control(0,h)
    const {view}=await f.watch(access)
    assert.equal(view.phase,'over')
    assert.equal(view.board,null)
    assert.equal(view.outcome.winner,0)
    if(countdown){
      await f.db.prepare("UPDATE rooms SET state=json_set(state,'$.starts',?,'$.finished.at',?) WHERE code=?")
        .bind(Date.now()-1000,Date.now()-2000,h.code).run()
      assert.equal((await f.watch(access)).view.board,null)
    }
  }
})

test('鬼ごっこのフレンド専用部屋も鍵を必須とし、フレンド招待用の個別情報を渡さない',async t=>{
  const f=setup(t)
  const {a,id}=await f.friends()
  const h=await f.send(a,'invite',{kind:'tag',friendId:id,key:'a'.repeat(32)})
  assert.equal(h.status,200)
  const {access}=await f.change(a,h,'enable')
  assert.equal((await f.send(null,'watch',{code:h.code})).status,404)
  assert.deepEqual((await f.watch(access)).view,{kind:'waiting',game:'tag'})
})

test('スピードの開始後は双方の公開札と残数だけを返す。未公開の山札と次の補充札は伏せる',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const f=setup(t),h=await f.create('speed')
  const {access}=await f.change(0,h,'enable')
  await start(f,h)
  t.mock.timers.tick(3100)
  const active=await f.watch(access)
  const {match}=await f.state(h)
  assert.deepEqual(active.view.board.hands,match.hands)
  assert.deepEqual(active.view.board.piles,match.piles)
  assert.deepEqual(active.view.board.stock,match.stock)
  assert.ok(!('packs' in active.view.board||'reserved' in active.view.board))
})

test('対局終了後にも手札・裏ドラ・履歴を公開しない',async t=>{
  for(const kind of ['mahjong','poker','daifugo']){
    const f=setup(t)
    const h=await f.create(kind),{access}=await f.change(0,h,'enable')
    await f.join(h)
    const r=await f.state(h)
    r.game.outcome=true
    if(kind==='mahjong'){
      r.match.done=true
      r.match.round.result={win:{seat:0,ura:['private'],yaku:[{name:'private'}]},reason:'和了'}
    }else if(kind==='poker'){
      r.match.stage='done'
      r.match.result={showdown:true,won:[40,0,0,0],delta:[30,-10,-10,-10],private:true}
    }else{
      r.match.order=[0,1,2,3]
      r.match.log.push({seat:1,text:'private'})
    }
    await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
    const {view}=await f.watch(access)
    assert.equal(view.kind,kind)
    assert.ok(!JSON.stringify(view).includes('private'))
    assert.ok(!view.hands&&!view.shown&&!view.log)
  }
})

test('番号の再利用で古いリンクは復活せず、新しい作成者の許可を引き継がない',async t=>{
  const f=setup(t)
  const a=await f.create()
  const old=await f.change(0,a,'enable')
  await f.db.prepare('DELETE FROM rooms WHERE code=?').bind(a.code).run()
  const b=await f.create('go',{},2)
  await f.db.prepare('UPDATE rooms SET code=? WHERE code=?').bind(a.code,b.code).run()
  assert.equal((await f.watch(old.access)).status,404)
  const current=await f.change(2,{...b,code:a.code},'enable')
  assert.equal((await f.watch(old.access)).status,404)
  assert.equal((await f.watch(current.access)).view.game,'go')
})

async function watchMatch(t,kind){
  const f=setup(t),h=await f.create(kind)
  const {access}=await f.change(0,h,'enable')
  await f.join(h)
  const r=await f.state(h)
  return async match=>{
    if(kind==='mahjong')r.match.round=match
    else r.match=match
    await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
    return (await f.watch(access)).view
  }
}

test('麻雀はチー・ポンの回答待ちだけを示し、選択肢と回答を伏せたまま手番を更新する',async t=>{
  const watch=await watchMatch(t,'mahjong')
  const r=deal(firstStart()),loners='m147p147s147z1234'
  r.hands.forEach((h,i)=>h.tiles=tiles([loners,'m147p147z123s1247','m147p147z123s3379',loners][i]))
  r.hands[0].draw='s3'
  r.wall[130]=r.wall[131]='z3'
  const choose=(r,i,type)=>apply(r,i,choices(r,i).find(c=>c.type===type).key)
  const discarded=apply(r,0,'discard:s3_')
  const waiting=choose(discarded,2,'pon')
  const v=await watch(waiting)
  assert.equal(v.responding,true)
  assert.deepEqual(v,await watch(discarded))
  assert.doesNotMatch(JSON.stringify(v),/"(pending|answers|choices|options|tiles|draw)":/)
  const after=await watch(choose(waiting,1,'chi'))
  assert.equal(after.responding,false)
  assert.equal(after.turn,2)
  assert.equal(after.seats[2].melds.length,1)
})

test('大富豪は都落ちを残り枚数と区別し、特殊な強さと革命・11バックの重複を示す',async t=>{
  const watch=await watchMatch(t,'daifugo')
  const fallen=play({...board(['fall','fTop'],[[4,5],[8,9],[0],[48]],full(4)),turn:2},[0])
  assert.equal(fallen.fallen,0)
  assert.deepEqual((await watch(fallen)).seats[0],{status:'都落ち',count:0})
  const special=async(rules,cards)=>{
    const rest=full().filter(x=>!cards.includes(x))
    const r=board(rules,[[...cards,...rest.splice(0,2)],rest.splice(0,4),rest.splice(0,4),rest.splice(0,4)])
    return (await watch(play(r,cards))).strength
  }
  const church=await special(['church'],set(13,3))
  assert.deepEqual(church.flags,['特別な強さ','革命不可'])
  assert.equal(church.label,'A 2 3 4 5 6 7 8 9 10 J Q K')
  const absolute=await special(['wild','joker','absolute'],[...set(6,4),52])
  assert.equal(absolute.label,'7 8 9 10 J Q K A 2 3 4 5 6 ★')
  const both=await special(['rev','jack'],set(11,4))
  assert.deepEqual(both.flags,['革命','11バック'])
  assert.equal(both.label,'3 4 5 6 7 8 9 10 J Q K A 2')
})

test('神経衰弱は対戦者が離れても不一致の札を2秒で伏せ、観戦では決着を書き込まない',async t=>{
  const f=setup(t),h=await f.create('memory')
  const {access}=await f.change(0,h,'enable'),g=await f.join(h)
  const {match:{deck}}=await f.state(h)
  const other=deck.findIndex(card=>rank(card)!==rank(deck[0]))
  const first=await f.send(0,'move',{...table(g),move:0})
  const pair=await f.send(0,'move',{...table(first),move:other})
  assert.equal(pair.status,200)
  const saved=await f.row(h),{settleAt}=await f.state(h)
  const at=async now=>(await (await watchRoom(f.db,{access},now)).json()).view
  assert.deepEqual((await at(settleAt-1)).board.open,[0,other])
  const after=await at(settleAt)
  assert.deepEqual(after.board.cards,Array(24).fill(null))
  assert.deepEqual(after.board.open,[])
  assert.equal(after.board.turn,1)
  assert.deepEqual(await at(settleAt+60000),after)
  assert.deepEqual(await f.row(h),saved)
  const r=await f.state(h)
  const last=deck.findIndex((card,i)=>i>0&&rank(card)===rank(deck[0]))
  Object.assign(r.match,{open:[0,last],taken:deck.map((_,i)=>i!==0&&i!==last),scores:[6,5],attempts:12})
  await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
  const final=await f.row(h)
  assert.equal((await at(settleAt-1)).outcome,null)
  const settled=await at(settleAt)
  assert.equal(settled.outcome.winner,0)
  assert.deepEqual(settled.board.scores,[7,5])
  assert.deepEqual(settled.board.cards,Array(24).fill('taken'))
  assert.deepEqual(await f.row(h),final)
})

test('ホッケーは一方の通信が5秒止まれば観戦だけでも一時停止を表示し、試合を書き換えない',async t=>{
  const f=setup(t),h=await f.create('hockey')
  const {access}=await f.change(0,h,'enable')
  await start(f,h)
  const r=await f.state(h),now=r.seen[0]
  r.seen[1]=now+2000
  await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
  const saved=await f.row(h)
  const at=async ms=>(await (await watchRoom(f.db,{access},now+ms)).json()).view
  assert.equal((await at(4999)).status,'playing')
  assert.equal((await at(5000)).status,'paused')
  assert.equal((await at(35000)).status,'paused')
  assert.deepEqual(await f.row(h),saved)
})

test('大富豪の8切りでは流れた札だけを表示し、次の場で取り除く',async t=>{
  const watch=await watchMatch(t,'daifugo')
  const cleared=play(board(['cut'],[[20,21,0,1],[8,9],[12,13],[4,5]]),[20,21])
  const v=await watch(cleared)
  assert.deepEqual(v.cards,[20,21])
  assert.deepEqual(v.cleared,{rule:'cut',owner:0})
  assert.ok(!v.log&&!v.hand)
  const next=await watch(play(cleared,[0]))
  assert.deepEqual(next.cards,[0])
  assert.equal(next.cleared,undefined)
})

test('別の人が4止めした場合に、流れた8の持ち主と応答後の手番を区別する',async t=>{
  const watch=await watchMatch(t,'daifugo')
  const cut=play(board(['cut','fourStop'],[[20,44],[4,5,12],[18,21],[6,35]]),[20])
  const v=await watch(act(cut,'fourStop',{cards:[4,5]}))
  assert.deepEqual(v.cleared,{rule:'fourStop',owner:0})
  assert.deepEqual(v.cards,[20])
  assert.equal(v.turn,1)
  assert.ok(!v.log&&!v.hands)
})
