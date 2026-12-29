import assert from 'node:assert/strict'

export const online=p=>p.locator('.hk-online')
export const state=(p,status,timeout=30000)=>p.locator('.hk-online[data-status='+status+']').waitFor({timeout})
export const press=(p,name)=>online(p).getByRole('button',{name,exact:true}).click()
export async function handshake(a,b,again=false){
  const label=again?'再開する':'準備完了'
  await Promise.all([a,b].map(p=>state(p,again?'paused':'standby')))
  await press(a,label)
  await online(a).getByText('相手の準備を待っています',{exact:true}).waitFor()
  await press(b,label)
  await Promise.all([a,b].map(p=>state(p,'playing')))
}

export async function quit(a,b){
  await press(a,'試合を終了')
  await press(a,'終了してホームへ')
  await a.locator('.game-card.hockey').waitFor()
  await state(b,'closed')
  await press(b,'ホームに戻る')
  await b.locator('.game-card.hockey').waitFor()
}

export async function finishMatch(a,b){
  // Park both mallets near a corner so real serves and rebounds settle a
  // game without injecting either a score or a server-side test command.
  for(const p of [a,b]){
    const pad=online(p).locator('canvas')
    const box=await pad.boundingBox()
    const wide=box.width>box.height
    await p.mouse.move(box.x+box.width*(wide?.10:.12),box.y+box.height*(wide?.12:.90))
    await p.mouse.down()
  }
  await Promise.all([a,b].map(p=>state(p,'over',300000)))
  await Promise.all([a,b].map(p=>p.mouse.up()))
  const score=p=>online(p).locator('.hk-hud .hk-score b').evaluateAll(ns=>ns.map(n=>Number(n.textContent)))
  const [s,t]=await Promise.all([score(a),score(b)])
  assert.deepEqual(s,[t[1],t[0]])
  assert.equal(Math.max(...s),5)
  assert.notEqual(s[0],s[1])
  for(const [p,n] of [[a,s],[b,t]])assert.match(await online(p).locator('h2').innerText(),n[0]>n[1]?/あなたの勝ち/:/相手の勝ち/)
  console.log('Matched final scores',s,t)
  return [s,t]
}

export async function lostRematch(p,first=false){
  const api='**/api/room'
  let lost=false
  await p.route(api,async route=>{
    if(lost)return route.abort()
    if(route.request().postDataJSON().move?.type!=='again')return route.continue()
    const answer=await route.fetch()
    const snapshot=await answer.json()
    lost=first?snapshot.status==='over'&&snapshot.votes.includes(snapshot.seat):snapshot.status==='standby'
    return lost?route.abort():route.fulfill({response:answer})
  })
  await press(p,'もう一度対戦')
  await press(p,'通信を待たずにホームへ')
  await p.locator('.game-card.hockey').waitFor()
  await p.unroute(api)
  const resume=p.locator('.resumes button').filter({hasText:'エアホッケー'})
  assert.equal(await resume.count(),1,'Player lost the seat of the new round')
  await resume.click()
  if(first){
    await online(p).getByText('再戦の準備中',{exact:true}).waitFor({timeout:10000})
    assert.equal(await online(p).locator('.hk-score,.hk-badge,.hk-save').count(),0)
    assert.doesNotMatch(await online(p).innerText(),/勝ち|あなた\d+点/)
    console.log('First voter resumed without exposing old score PASS')
    return
  }
  await state(p,'standby')
  console.log('New round recovered after lost rematch acknowledgement PASS')
}
