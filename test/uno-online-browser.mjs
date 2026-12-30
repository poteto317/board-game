// node --experimental-strip-types test/uno-online-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture({includeUno:true})
const card=p=>p.locator('.game-card.uno')
const modes=p=>p.locator('.modes.uno')
const capture=async(p,name)=>{
  if(!process.argv.includes('capture'))return
  await mkdir('work/uno-qa',{recursive:true})
  await p.screenshot({path:'work/uno-qa/'+name+(wk?'-wk':'')+'.png'})
}
function gate(){const {promise,resolve}=Promise.withResolvers();return {promise,resolve}}
async function desk(code){
  const row=await f.db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
  return {...JSON.parse(row.state),revision:row.revision}
}
async function waitPly(code,target){
  const limit=Date.now()+10000
  while(Date.now()<limit){
    const d=await desk(code)
    if(d.match.ply>=target)return d
    await new Promise(r=>setTimeout(r,100))
  }
  throw Error('timed out waiting for ply>='+target)
}
async function playTurn(p){
  const playable=p.locator('.uno-card-btn[data-playable=true]')
  if(await playable.count()>0){
    await playable.first().click()
    if(await p.locator('.uno-colors').count()>0)await p.locator('.uno-colors button.uno-red').click()
    else await p.locator('.uno-actions .primary').click()
  }else if(await p.getByRole('button',{name:'パス（手札に残す）'}).count()>0){
    await p.getByRole('button',{name:'パス（手札に残す）'}).click()
  }else{
    await p.getByRole('button',{name:'山札から引く'}).click()
  }
}
async function pair(a,b){
  await card(a).click()
  await modes(a).getByText('部屋をつくる',{exact:true}).click()
  await button(a,'部屋をつくる').click()
  const code=await a.locator('.room-code b').innerText()
  await card(b).click()
  await modes(b).getByText('部屋に参加',{exact:true}).click()
  const form=b.locator('dialog[open] .join-form')
  await form.locator('input').fill(code)
  await form.locator('button').click()
  await a.locator('.uno-table').waitFor()
  await b.locator('.uno-table').waitFor()
  return code
}

async function onlineSyncLatePollLostReplyAndResignAutoClose(){
  const held=gate(),release=gate()
  let holdPoll=false,dropMove=false
  const a=await f.device(null,390,844,{after:async data=>{
    if(holdPoll&&data.op==='read'){holdPoll=false;held.resolve();await release.promise}
    if(dropMove&&data.op==='move'){dropMove=false;return 'drop'}
  }})
  const b=await f.device(null,844,390)
  try{
    const code=await pair(a,b)
    await capture(a,'online')

    // 手番外の b が投了確認を開いている間に a が着手すると自動閉鎖する（L-037）
    await b.locator('.uno-dialog .modal-head [aria-label="投了"]').click()
    await b.getByText('投了しますか？').waitFor()

    // 先行 poll を保留してから a が着手し、古い poll が後着しても巻き戻らない（L-040）
    holdPoll=true
    await held.promise
    await playTurn(a)
    const after1=(await waitPly(code,1)).match.ply
    assert.ok(after1>=1)
    release.resolve()
    await b.getByText('投了しますか？').waitFor({state:'detached'})
    await a.waitForTimeout(1300)
    assert.equal((await desk(code)).match.ply,after1)

    // ホームへ戻って復帰できる
    await a.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    await button(a,'ホームに戻る').click()
    await a.locator('.resumes button').filter({hasText:'UNO'}).first().click()
    await a.locator('.uno-table').waitFor()

    // 応答消失時でも二重適用されず再読込で復帰する（L-1344）
    let active=await desk(code)
    for(let i=0;i<8&&active.match.turn!==0;i++){
      await playTurn(b)
      active=await waitPly(code,active.match.ply+1)
      await a.waitForTimeout(1100)
    }
    assert.equal(active.match.turn,0)
    const plyBefore=active.match.ply
    dropMove=true
    await playTurn(a)
    await a.locator('.uno-alert').getByText(/再接続/).waitFor()
    await waitPly(code,plyBefore+1)
    await a.locator('.uno-alert').waitFor({state:'detached'})
    assert.equal((await desk(code)).match.ply,plyBefore+1)

    // 投了後は決着画面になり、閉じるで確認なし即退出できる（L-8562）
    await a.locator('.uno-dialog .modal-head [aria-label="投了"]').click()
    await button(a,'投了する').click()
    await a.locator('.uno-summary').waitFor()
    await b.locator('.uno-summary').waitFor()
    await a.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    assert.equal(await a.locator('.uno-dialog').count(),0)
  }finally{
    release.resolve()
    await a.close().catch(()=>{})
    await b.close().catch(()=>{})
  }
}

async function rematchAndFriendCpuTick(){
  const [actA,actB]=await f.friends()
  let failSave=true
  const a=await f.device(actA,1366,820,{after:data=>{
    if(failSave&&data.op==='save'&&data.entries?.some(e=>e.key.startsWith('banbiyori-uno-v1-'))){
      failSave=false
      return 'drop'
    }
  }})
  const b=await f.device(actB,390,844)
  try{
    // フレンド招待で 3人卓（人間2＋CPU1）を作る
    await card(a).click()
    await modes(a).getByText('フレンドを招待',{exact:true}).click()
    await a.locator('.friend-row .choose-game').first().click()
    await a.locator('.uno-options button').filter({hasText:'3人'}).click()
    await a.locator('.send-invite').click()
    await a.locator('.friend-wait').waitFor()
    await b.locator('.friends-open').click()
    await b.locator('.accept-invite').click()
    await a.locator('.uno-table').waitFor()
    await b.locator('.uno-table').waitFor()
    const invRow=await f.db.prepare("SELECT code,state FROM rooms WHERE json_extract(state,'$.options.count')=3 ORDER BY rowid DESC LIMIT 1").first()
    const invState=JSON.parse(invRow.state)
    const beforePly=invState.match.ply
    invState.match.turn=2
    await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(invState),invRow.code).run()
    // ブラウザ自動 poll の op:'tick' で CPU 手番が進み、画面にも反映されることを検証
    await waitPly(invRow.code,beforePly+1)
    await a.locator('.uno-log').getByText(/CPU/).waitFor()

    // 席0が途中投了 -> 保存初回 drop でも再試行／保存状態表示が機能する（L-8555）
    await a.locator('.uno-dialog .modal-head [aria-label="投了"]').click()
    await button(a,'投了する').click()
    await a.locator('.uno-summary').waitFor()
    await a.getByText(/対戦成績を保存/).waitFor()
    const limit=Date.now()+10000
    while(Date.now()<limit){
      const rows=await f.db.prepare("SELECT key FROM player_records WHERE key LIKE 'banbiyori-uno-v1-%'").all()
      if(rows.results.length===1)break
      await a.waitForTimeout(200)
    }
    const saved=await f.db.prepare("SELECT key FROM player_records WHERE key LIKE 'banbiyori-uno-v1-%'").all()
    assert.equal(saved.results.length,1)
    // フレンド2人卓の通常決着 -> 再戦合意 -> フレンド解除後の noRematch 検証
    await b.locator('.uno-seat[data-done=true]').waitFor()
    for(let k=0;k<5&&await b.locator('.uno-summary').count()===0;k++){
      const resignBtn=b.locator('.uno-dialog .modal-head [aria-label="投了"]')
      if(await resignBtn.count()===0)break
      await resignBtn.click()
      await button(b,'投了する').click().catch(()=>{})
      await b.waitForTimeout(300)
    }
    await b.locator('.uno-summary').waitFor()
    await a.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    await b.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    await card(a).click()
    await modes(a).getByText('フレンドを招待',{exact:true}).click()
    await a.locator('.friend-row .choose-game').first().click()
    await a.locator('.send-invite').click()
    await a.locator('.friend-wait').waitFor()
    await b.locator('.friends-open').click()
    await b.locator('.accept-invite').click()
    await a.locator('.uno-table').waitFor()
    await b.locator('.uno-table').waitFor()
    const fRow=await f.db.prepare("SELECT code,state,revision FROM rooms WHERE json_extract(state,'$.options.count')=2 ORDER BY rowid DESC LIMIT 1").first()
    const fState=JSON.parse(fRow.state)
    fState.match.order=[0,1];fState.match.winner=0;fState.match.winScore=10
    fState.game.outcome=true;fState.finished=Date.now()
    await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(fState),fRow.code).run()
    await a.locator('.uno-summary').waitFor()
    await b.locator('.uno-summary').waitFor()
    await button(a,'もう一度').click()
    await button(b,'もう一度').click()
    await a.locator('.uno-table .uno-center').waitFor()
    await b.locator('.uno-table .uno-center').waitFor()
    assert.equal((await desk(fRow.code)).round,2)
    // フレンド解除後に再戦すると noRematch エラーが出て復帰先が消える
    const fRow2=await f.db.prepare('SELECT code,state,revision FROM rooms WHERE code=?').bind(fRow.code).first()
    const fState2=JSON.parse(fRow2.state)
    fState2.match.order=[0,1];fState2.match.winner=1;fState2.match.winScore=8
    fState2.game.outcome=true;fState2.finished=Date.now()
    await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(fState2),fRow.code).run()
    await f.db.prepare('DELETE FROM friendships WHERE id=(SELECT friendship FROM rooms WHERE code=?)').bind(fRow.code).run()
    await a.locator('.uno-summary').waitFor()
    await button(a,'もう一度').click()
    await a.locator('.uno-alert').getByText(/再戦できません/).waitFor()
    await a.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    assert.equal(await a.locator('.resumes button').filter({hasText:'UNO'}).count(),0)
  }finally{
    await a.close().catch(()=>{})
    await b.close().catch(()=>{})
  }
}

async function rematchAbortAndRenewVote(){
  const a=await f.device(),b=await f.device()
  try{
    const code=await pair(a,b)
    // サーバー側で通常決着状態を作る
    const row=await f.db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
    const state=JSON.parse(row.state)
    state.match.order=[0,1];state.match.winner=0;state.match.winScore=12
    state.game.outcome=true;state.finished=Date.now()
    await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(state),code).run()
    await a.locator('.uno-summary').waitFor()
    await b.locator('.uno-summary').waitFor()
    // 1) 確定エラー(400 invalid)で op:'next' が失敗したとき keepUnoSeat が解除されホームに戻るボタンが残らない
    let failNext=true
    await b.route('**/api/room',route=>{
      if(failNext&&route.request().postDataJSON().op==='next'){
        failNext=false
        return route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({error:'invalid'})})
      }
      return route.fallback()
    })
    await button(b,'もう一度').click()
    await b.locator('.uno-alert').waitFor()
    await b.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    assert.equal(await b.locator('.resumes button').filter({hasText:'UNO'}).count(),0,'definitive next failure must roll back keepUnoSeat')
    // 部屋へ戻り再戦テストを続行
    await card(b).click()
    await modes(b).getByText('部屋に参加',{exact:true}).click()
    const form=b.locator('dialog[open] .join-form')
    await form.locator('input').fill(code)
    await form.locator('button').click()
    // rejectUnoRematch でゲストの座席トークンも破棄されたため、番号で再入室すると満員になる
    await b.getByText('この部屋はすでに満員です。').waitFor()
    await b.close()
  }finally{
    await a.close().catch(()=>{})
    await b.close().catch(()=>{})
  }
  // 2) abort() 後の poll 解決による rejectUnoRematch と、409 conflict 時の canRenewVote 再送
  const c=await f.device(),d=await f.device()
  try{
    const code=await pair(c,d)
    const row=await f.db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
    const state=JSON.parse(row.state)
    state.match.order=[0,1];state.match.winner=0;state.match.winScore=12
    state.game.outcome=true;state.finished=Date.now()
    await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(state),code).run()
    await c.locator('.uno-summary').waitFor()
    await d.locator('.uno-summary').waitFor()
    // abort 後に poll 解決を待ち、未投票のままなら再入室せずともホームで戻るボタンが出ない
    let drop=true
    const holdNext=gate(),releaseNext=gate()
    let conflictHeld=false
    await d.route('**/api/room',async route=>{
      const body=route.request().postDataJSON()
      if(drop&&body.op==='next'){drop=false;return route.abort()}
      if(conflictHeld&&body.op==='next'){conflictHeld=false;holdNext.resolve();await releaseNext.promise;return route.fallback()}
      return route.fallback()
    })
    await button(d,'もう一度').click()
    await d.locator('.uno-alert').waitFor()
    await d.locator('.uno-alert').waitFor({state:'detached'})
    // c が先に投票するタイミングで d の古い版 op:'next' を保留→409→read→canRenewVote 再送でラウンド2へ進む
    conflictHeld=true
    await button(d,'もう一度').click()
    await holdNext.promise
    await button(c,'もう一度').click()
    await c.getByText('相手の返事を待っています').waitFor()
    // ゲストが再戦投票後にホームへ戻って再開しても、空白にならず待機画面（1/2人）が出る
    await c.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
    await c.locator('.resumes button').filter({hasText:'UNO'}).first().click()
    await c.getByText('再戦の返事を待っています').waitFor()
    await c.getByText(/1\/2人/).waitFor()
    assert.equal(await c.locator('.uno-standings').count(),0)
    releaseNext.resolve()
    await c.locator('.uno-table .uno-center').waitFor()
    await d.locator('.uno-table .uno-center').waitFor()
    assert.equal((await desk(code)).round,2)
  }finally{
    await c.close().catch(()=>{})
    await d.close().catch(()=>{})
  }
}

try{
  await onlineSyncLatePollLostReplyAndResignAutoClose()
  await rematchAndFriendCpuTick()
  await rematchAbortAndRenewVote()
  console.log('OK uno online browser',wk?'WebKit':'Chrome')
}finally{
  await f.close()
}
