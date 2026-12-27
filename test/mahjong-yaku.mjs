import assert from 'node:assert/strict'
import test from 'node:test'
import {waits} from '../lib/mahjong/actions.ts'
import {deal,firstStart} from '../lib/mahjong/model.ts'
import {score} from '../lib/mahjong/score.ts'
import {kinds,normal,tiles,validTile,wall} from '../lib/mahjong/tiles.ts'
import {view,visibleGuideHand} from '../lib/mahjong/view.ts'
import {catalog,filterYaku,findYaku,findResultArticle} from '../lib/mahjong/yaku.ts'

const byRank=[
  [1,'立直 一発 門前清自摸和 役牌 場風 自風 断幺九 平和 一盃口 海底摸月 河底撈魚 嶺上開花 槍槓'],
  [2,'ダブル立直 七対子 対々和 三色同順 一気通貫 混全帯幺九 三暗刻 三槓子 三色同刻 混老頭 小三元'],
  [3,'混一色 純全帯幺九 二盃口'],[6,'清一色'],
  ['役満','天和 地和 国士無双 四暗刻 大三元 小四喜 字一色 緑一色 清老頭 四槓子 九蓮宝燈'],
  ['ダブル役満','大四喜 国士無双十三面 四暗刻単騎 純正九蓮宝燈']
]
const reduced='三色同順 一気通貫 混全帯幺九 混一色 純全帯幺九 清一色'.split(' ')
const closed='立直 一発 門前清自摸和 平和 一盃口 ダブル立直 七対子 二盃口 天和 地和 国士無双 四暗刻 九蓮宝燈 国士無双十三面 四暗刻単騎 純正九蓮宝燈'.split(' ')
const rank=x=>x==='役満'?'*':x==='ダブル役満'?'**':x
const names=(q,filter='all')=>filterYaku(q,filter).map(y=>y.name)
const inventory=wall().sort()
function available(items){
  const remaining=inventory.slice()
  for(const t of items){
    const i=remaining.indexOf(t)
    if(i<0)return false
    remaining.splice(i,1)
  }
  return true
}
test('43項目を網羅し表示の順番、鳴きの条件、翻数が卓の規則に合う',()=>{
  assert.equal(catalog.length,43)
  assert.deepEqual(names(''),catalog.map(y=>y.name))
  assert.deepEqual(catalog.map(y=>y.han),byRank.flatMap(([n,s])=>s.split(' ').map(()=>n)))
  for(const [han,s] of byRank)for(const name of s.split(' ')){
    const entry=findYaku(name)
    assert.equal(entry?.name,name)
    assert.equal(entry.han,han)
    assert.equal(entry.open,closed.includes(name)?undefined:reduced.includes(name)?han-1:han,name)
    assert.ok(entry.reading&&entry.rule&&entry.tip,name)
  }
  assert.equal(available(tiles('m5555')),false)
  assert.equal(available(tiles('p00')),false)
  assert.equal(available(tiles('s5550')),true)
})
test('得点欄の名称と通称を探せる。検索と絞り込みを同時に使える',()=>{
  for(const name of ['白','發','中'])assert.equal(findYaku('翻牌 '+name)?.name,'役牌')
  for(const wind of '東南西北')for(const kind of ['場風','自風'])assert.equal(findYaku(kind+' '+wind)?.name,kind)
  for(const name of ['ドラ','裏ドラ','赤ドラ','翻牌','未登録'])assert.equal(findYaku(name),undefined)
  assert.deepEqual(names('　ﾀﾝﾔｵ '),['断幺九'])
  assert.deepEqual(names('たんやお'),['断幺九'])
  assert.ok(names('発').includes('役牌'))
  assert.deepEqual(names('イッツー'),['一気通貫'])
  for(const y of ['翻牌 白','翻牌 發','翻牌 発','翻牌 中','自風 南','自風　西','場風 東','場風南']){
    assert.deepEqual(names(y),[y.startsWith('翻牌')?'役牌':y.slice(0,2)],y)
    assert.deepEqual(names(y,'closed'),[])
  }
  assert.deepEqual(names('チャンタ','open'),['混全帯幺九'])
  assert.deepEqual(names('三色','closed'),[])
  assert.deepEqual(names('役がない'),[])
  assert.deepEqual(names('','closed').sort(),closed.slice().sort())
  assert.equal(names('','open').length,43-closed.length)
  assert.equal(names('','limit').length,15)
  assert.ok(names('','beginner').includes('役牌')&&names('','beginner').length<10)
})

// Rebuild the exact hand shown in the guide. The named situations here
// are independent of its explanatory text. South seat in the East round.
function check(y,openIndex=-1){
  const {groups,method}=y.example
  const all=groups.flatMap(g=>g.items)
  const marked=groups.filter(g=>g.win>=0)
  assert.ok(groups.some(g=>g.focus))
  assert.ok(available(all))
  assert.equal(marked.length,1)
  const target=marked[0],tile=target.items[target.win]
  assert.ok(validTile(tile)&&!target.meld)
  const r=deal(firstStart(inventory))
  const seat=y.name==='天和'?0:1
  const h=r.hands[seat]
  h.tiles=[]
  h.draw=undefined
  for(const [i,g] of groups.entries()){
    assert.ok(g.items.length&&g.items.every(validTile))
    if(g.meld){
      assert.deepEqual(tiles(g.meld),g.items)
      if(g.items.length===4)r.kans++
      h.melds.push(g.meld)
    }else if(i===openIndex){
      assert.equal(g.items.length,3)
      assert.notEqual(g,target)
      h.melds.push(g.items[0][0]+g.items.map(t=>t[1]).join('')+'-')
    }else h.tiles.push(...g.items.filter((_,i)=>i!==g.win))
  }
  assert.equal(all.length,14+r.kans)
  assert.equal(h.tiles.length,13-3*h.melds.length)
  const ready=waits(h)
  assert.ok(ready.includes(normal(tile)),y.name+' '+ready+' <- '+tile)
  if(y.name==='国士無双十三面')assert.deepEqual(ready.sort(),tiles('m19p19s19z1234567').sort())
  if(y.name==='純正九蓮宝燈')assert.deepEqual(ready.sort(),kinds.filter(t=>t[0]===tile[0]).sort())
  if(y.name==='四暗刻単騎')assert.deepEqual(ready,[tile])
  if(!['天和','地和'].includes(y.name))h.river.push({tile:kinds.find(t=>!ready.includes(t)&&available([...all,t]))})
  if(['立直','一発'].includes(y.name))h.riichi=1
  if(y.name==='ダブル立直')h.riichi=2
  if(y.name==='一発')h.ippatsu=true
  if(y.name==='槍槓'){
    assert.ok(available([...all,tile,tile,tile]))
    r.pending={tile,added:tile[0]+tile[1].repeat(3)+'-'+tile[1],answers:[]}
  }
  if(y.name==='嶺上開花'){
    assert.ok(r.kans>0)
    r.rinshan=true
  }
  if(['海底摸月','河底撈魚'].includes(y.name))r.cursor=122-r.kans
  assert.equal(method==='配牌',y.name==='天和')
  const ron=method==='ロン'
  if(!ron)h.draw=tile
  r.turn=ron?2:seat
  const result=score(r,seat,ron?tile:undefined)
  const hit=result?.yaku.find(item=>findYaku(item.name)===y)
  assert.equal(hit?.han,rank(openIndex<0?y.han:y.open),y.name+' '+JSON.stringify(result?.yaku))
}

for(const y of catalog)test('実際に採点する　'+y.name,()=>{
  check(y)
  if(reduced.includes(y.name)){
    const i=y.example.groups.findIndex(g=>!g.meld&&g.win<0&&g.items.length===3)
    assert.ok(i>=0)
    check(y,i)
  }
})

test('結果から三元牌や風牌、加点に対応した解説だけを選ぶ',()=>{
  for(const name of ['ドラ','赤ドラ','裏ドラ'])assert.equal(findResultArticle(name),'ドラ')
  for(const [name,article] of [['翻牌 白','役牌'],['自風 西','自風'],['場風 東','場風'],['平和','平和']]){
    assert.equal(findResultArticle(name),findYaku(article))
  }
  for(const name of ['新ドラ','未登録','ドラ役'])assert.equal(findResultArticle(name),undefined)
})

test('比較欄は公開中の自分の牌だけ。受け渡し、解説、古い対局、結果、席の不一致は隠す',()=>{
  const r=deal(firstStart(inventory))
  const data=({tiles,draw,melds})=>({tiles,draw,melds})
  const local={session:{match:{round:r}},live:null,seat:1,curtain:false,frame:null,stale:false}
  assert.deepEqual(visibleGuideHand(local),data(r.hands[1]))
  const live={...local,session:null,live:{seat:1,view:view(r,1)}}
  assert.deepEqual(visibleGuideHand(live),data(r.hands[1]))
  const updated=deal(firstStart(inventory.slice().reverse()))
  assert.deepEqual(visibleGuideHand({...live,live:{seat:1,view:view(updated,1)}}),data(updated.hands[1]))
  for(const change of [{curtain:true},{frame:{}},{stale:true},{session:null},{live:live.live}])
    assert.equal(visibleGuideHand({...local,...change}),undefined)
  for(const change of [{seat:0},{live:{seat:1}},{live:{seat:1,view:view(r,2)}},{live:{seat:2,view:view(r,1)}}])
    assert.equal(visibleGuideHand({...live,...change}),undefined)
  r.result={reason:'流局',delta:[0,0,0,0]}
  assert.equal(visibleGuideHand(local),undefined)
  assert.equal(visibleGuideHand({...live,live:{seat:1,view:view(r,1)}}),undefined)
})

test('通信が途切れた部屋では比較を止め、再接続時は更新後の自席を表示。端末内の卓は圏外でも比較できる',()=>{
  const r=deal(firstStart(inventory))
  const local={session:{match:{round:r}},live:null,seat:0,curtain:false,frame:null,stale:false}
  const room={...local,session:null,live:{seat:0,view:view(r,0)}}
  assert.ok(visibleGuideHand(local,true))
  assert.equal(visibleGuideHand(room,true),undefined)
  const fresh=deal(firstStart(inventory.slice().reverse()))
  assert.deepEqual(visibleGuideHand({...room,live:{seat:0,view:view(fresh,0)}},false)?.tiles,fresh.hands[0].tiles)
})
