// node --experimental-strip-types test/uno-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture({includeUno:true})
const capture=async(p,name)=>{
  if(!process.argv.includes('capture'))return
  await mkdir('work/uno-qa',{recursive:true})
  await p.screenshot({path:'work/uno-qa/'+name+(wk?'-wk':'')+'.png'})
}
const card=p=>p.locator('.game-card.uno')
const modes=p=>p.locator('.modes.uno')
const topDialog=p=>p.locator('dialog[open]').last()

async function checkFits(p,label){
  const {width,height}=p.viewportSize()
  const box=await p.locator('.uno-dialog').boundingBox()
  assert.ok(box&&box.x>=-2&&box.y>=-2&&box.x+box.width<=width+2&&box.y+box.height<=height+2,label+' dialog '+JSON.stringify(box))
  const overflow=await p.locator('.uno-dialog').evaluate(el=>el.scrollWidth>el.clientWidth+2)
  assert.equal(overflow,false,label+' horizontal overflow')
}

async function tutorialAndEntries(){
  const p=await f.device(null,390,844,{motion:true})
  // ホームのゲーム数と入口
  assert.equal(await p.locator('.covers .game-card').count(),16)
  await p.locator('.solo-shortcut').click()
  await p.locator('.solo-game.uno').click()
  await modes(p).waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('button',{name:'部屋をつくる'}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.modes.uno').waitFor({state:'detached'})
  await p.locator('.tutorial-open').click()
  await p.locator('.tutorial-course.uno').click()
  // 4段階チュートリアル完走
  // 1: 色一致の赤5
  await p.locator('.uno-card-btn[data-playable=true]').first().click()
  await p.locator('.uno-card-btn[aria-pressed=true]').waitFor()
  await p.locator('.uno-actions .primary').click()
  await button(p,'次のステップへ').click()
  // 2: ワイルドで青を選ぶ
  await p.locator('.uno-card-btn[data-playable=true]').first().click()
  await p.locator('.uno-colors button.uno-blue').click()
  await button(p,'次のステップへ').click()
  // 3: UNO! 宣言して出す
  await p.locator('.uno-call').click()
  assert.equal(await p.locator('.uno-call').getAttribute('aria-pressed'),'true')
  await p.locator('.uno-card-btn[data-playable=true]').first().click()
  await p.locator('.uno-actions .primary').click()
  await button(p,'次のステップへ').click()
  // 4: 最後の1枚を出して上がる
  await p.locator('.uno-card-btn[data-playable=true]').first().click()
  await p.locator('.uno-actions .primary').click()
  await button(p,'メニューに戻る').click()
  // チュートリアルは記録を残さない
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('banbiyori-uno-')).length),0)
  await p.close()
}

async function sharedCurtainAndViewports(){
  const p=await f.device(null,320,568)
  await card(p).click()
  await modes(p).getByText('1台で遊ぶ',{exact:true}).click()
  await button(p,'ゲーム開始').click()
  // カーテン中は手札 DOM が 0 件（閉じる確認を開いても背後に手札を出さない）
  await p.locator('.uno-curtain').waitFor()
  assert.equal(await p.locator('.uno-card-btn').count(),0)
  await p.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
  await topDialog(p).getByText('ホームに戻りますか？').waitFor()
  assert.equal(await p.locator('.uno-card-btn').count(),0)
  await button(topDialog(p),'続ける').click()
  await button(p,'手札を見る').click()
  await p.locator('.uno-table').waitFor()
  assert.ok(await p.locator('.uno-card-btn').count()>=7)
  // 4画面幅チェック
  for(const [w,h,name] of [[320,568,'narrow'],[390,844,'phone'],[844,390,'land'],[1366,820,'wide']]){
    await p.setViewportSize({width:w,height:h})
    await p.waitForTimeout(150)
    await checkFits(p,name)
    if(name==='wide')await capture(p,'wide')
  }
  // 1手進めて交代するとカーテンが再表示され手札 DOM が 0 件に戻る
  const sp=p.locator('.uno-card-btn[data-playable=true]')
  if(await sp.count()>0){
    await sp.first().click()
    if(await p.locator('.uno-colors').count()>0)await p.locator('.uno-colors button.uno-red').click()
    else await p.locator('.uno-actions .primary').click()
  }else{
    await button(p,'山札から引く').click()
    if(await p.getByRole('button',{name:'パス（手札に残す）'}).count()>0)await p.getByRole('button',{name:'パス（手札に残す）'}).click()
  }
  await p.waitForTimeout(150)
  if(await p.locator('.uno-curtain').count()>0){
    assert.equal(await p.locator('.uno-card-btn').count(),0)
  }
  // 閉じる -> 終了してホームへ
  await p.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
  await topDialog(p).getByText('ホームに戻りますか？').waitFor()
  await button(topDialog(p),'終了してホームへ').click()
  assert.equal(await p.locator('.uno-dialog').count(),0)
  // 1台で遊ぶ（3人・人間2+CPU1）ではCPU手番中に席0の手札DOMが出ない
  await card(p).click()
  await modes(p).getByText('1台で遊ぶ',{exact:true}).click()
  await p.locator('.uno-options button').filter({hasText:'3人'}).click()
  await button(p,'ゲーム開始').click()
  await p.clock.install()
  await p.clock.pauseAt((await p.evaluate(()=>Date.now()))+1000)
  let sawCpu=false
  for(let step=0;step<12;step++){
    if(await p.locator('.uno-curtain').count()>0)await button(p,'手札を見る').click()
    const status=await p.locator('.uno-status').innerText()
    if(status.includes('CPU')){
      assert.equal(await p.locator('.uno-card-btn').count(),0,'CPU turn must not expose seat 0 hand')
      sawCpu=true
      break
    }
    const play=p.locator('.uno-card-btn[data-playable=true]')
    if(await play.count()>0){
      await play.first().click()
      if(await p.locator('.uno-colors').count()>0)await p.locator('.uno-colors button.uno-red').click()
      else await p.locator('.uno-actions .primary').click()
    }else if(await p.getByRole('button',{name:'パス（手札に残す）'}).count()>0){
      await p.getByRole('button',{name:'パス（手札に残す）'}).click()
    }else{
      await button(p,'山札から引く').click()
    }
  }
  assert.equal(sawCpu,true,'shared 3p game must reach CPU turn')
  await p.close()
}

async function cpuFocusPauseAndRecord(){
  const [actor]=await f.friends()
  const p=await f.device(actor,1366,820)
  await p.clock.install()
  await card(p).click()
  await modes(p).getByText('CPUと対戦',{exact:true}).click()
  await button(p,'ゲーム開始').click()
  await p.locator('.uno-table').waitFor()
  await p.clock.pauseAt((await p.evaluate(()=>Date.now()))+1000)
  // あなたの手番: CPU 手番になるまで進めてフォーカス維持と一時停止を確認（L-416 / L-580）
  const playable=p.locator('.uno-card-btn[data-playable=true]')
  let cpuTurnReady=false
  for(let k=0;k<12;k++){
    if((await p.locator('.uno-status').innerText()).includes('CPU')){cpuTurnReady=true;break}
    if(await playable.count()>0){
      await playable.first().click()
      if(await p.locator('.uno-colors').count()>0)await p.locator('.uno-colors button.uno-red').click()
      else await p.locator('.uno-actions .primary').click()
    }else if(await p.getByRole('button',{name:'パス（手札に残す）'}).count()>0){
      await p.getByRole('button',{name:'パス（手札に残す）'}).click()
    }else{
      await button(p,'山札から引く').click()
    }
    if(k===0)assert.ok(await p.evaluate(()=>!!document.activeElement?.closest('.uno-dialog')),'focus stays in dialog')
    if((await p.locator('.uno-status').innerText()).includes('CPU')){cpuTurnReady=true;break}
  }
  assert.equal(cpuTurnReady,true,'must reach CPU turn before checking pause')
  // ダイアログ表示中は CPU タイマーが止まる（L-580）
  await p.locator('.uno-dialog .modal-head [aria-label="遊び方"]').click()
  const pausedStatus=await p.locator('.uno-status').innerText()
  assert.ok(pausedStatus.includes('CPU'),'must pause on CPU turn')
  const pausedLog=await p.locator('.uno-log').innerText()
  await p.clock.runFor(2500)
  assert.equal(await p.locator('.uno-status').innerText(),pausedStatus)
  assert.equal(await p.locator('.uno-log').innerText(),pausedLog)
  await button(topDialog(p),'戻る').click()
  // 400ms 経過時点でタブ非表示にすると停止し、復帰後は残り時間(450ms)で進む
  await p.clock.runFor(400)
  assert.equal(await p.locator('.uno-log').innerText(),pausedLog)
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.locator('.player-guard').waitFor()
  await p.clock.runFor(2500)
  assert.equal(await p.locator('.uno-status').textContent(),pausedStatus)
  assert.equal(await p.locator('.uno-log').textContent(),pausedLog)
  await p.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.locator('.player-guard').waitFor({state:'detached'})
  await p.clock.runFor(250)
  assert.equal(await p.locator('.uno-log').innerText(),pausedLog)
  await p.clock.runFor(250)
  await p.locator('.uno-log').getByText(/^CPU 1/).waitFor({timeout:3000})
  // 完走するまで進めて成績保存と決着後即退出（L-8562）を確認
  for(let i=0;i<220;i++){
    if(await p.locator('.uno-summary').count()>0)break
    const status=await p.locator('.uno-status').innerText()
    if(status.includes('あなたの番')||status.includes('引いた札')){
      if(await p.locator('.uno-catch').count()>0)await p.locator('.uno-catch').click()
      else if(await playable.count()>0){
        if(await p.locator('.uno-call').isEnabled()&&await p.locator('.uno-call').getAttribute('aria-pressed')!=='true'){
          await p.locator('.uno-call').click()
        }
        await playable.first().click()
        if(await p.locator('.uno-colors').count()>0)await p.locator('.uno-colors button.uno-red').click()
        else if(await p.locator('.uno-actions .primary').isVisible())await p.locator('.uno-actions .primary').click()
      }else if(await p.getByRole('button',{name:'パス（手札に残す）'}).count()>0){
        await p.getByRole('button',{name:'パス（手札に残す）'}).click()
      }else if(await p.getByRole('button',{name:'山札から引く'}).isEnabled()){
        await p.getByRole('button',{name:'山札から引く'}).click()
      }
    }
    await p.clock.runFor(950)
  }
  await p.locator('.uno-summary').waitFor()
  await p.clock.resume()
  await p.getByText(/対戦成績を保存/).waitFor()
  const saved=await f.db.prepare("SELECT key FROM player_records WHERE key LIKE 'banbiyori-uno-v1-%'").all()
  assert.equal(saved.results.length,1)
  // 決着後は確認なしで即退出できる（L-8562）
  await p.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
  assert.equal(await p.locator('.uno-dialog').count(),0)
  await p.close()
}

try{
  await tutorialAndEntries()
  await sharedCurtainAndViewports()
  await cpuFocusPauseAndRecord()
  console.log('OK uno browser',wk?'WebKit':'Chrome')
}finally{
  await f.close()
}
