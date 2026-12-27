import {afterDiscard,isClosed,type Option} from './actions.ts'
import {assess,callOption,discardPlan,specialReason,threats,valueHonor} from './advice.ts'
import {handStock} from './handShapes.ts'
import {handRoutes,position,winningRoles,type Cut,type Role,type Route} from './handRoutes.ts'
import {edge,isRed,name,normal,rank,tiles,type Tile} from './tiles.ts'
import type {View} from './view.ts'

type Reply={option:Option;reason:string;use:Tile[];recommended:boolean}
export type Plan=Route&{reason:string;why?:string}
export type Guide={
  routes:Plan[]
  win?:{option:Option;yaku:Role[];reason:string}
  calls?:Reply[]
  guard?:{cut?:Cut;reason:string}
  fallback?:{cut?:Cut;reason:string;improve:Tile[]}
}

function replies(v:View){
  const best=callOption(v)
  const closed=isClosed(v.own)
  return v.options.map(option=>{
    const use=option.meld?tiles(option.meld):[]
    if(option.tile)use.splice(use.indexOf(option.tile),1)
    let reason=specialReason(option)
    if(option.type==='pass'){
      reason=closed?'鳴かずに、ほかの人の牌を使わない「門前」のまま進めます。':'この牌を使わずに、今の手牌を残します。'
    }else if(option.tile&&valueHonor(v,option.tile)){
      reason=name(option.tile)+'の組ができ、役牌が確定します。'
    }else{
      const set=tiles(option.meld!)
      if(set.some(edge))reason+='この組では断幺九を作れません。'
      else if(!v.own.melds.flatMap(tiles).some(edge))reason+='残りも2〜8の数字だけにすれば断幺九です。'
      else reason+='ほかの組も合わせて役を作る必要があります。'
    }
    if(closed&&option.meld)reason+='鳴くとリーチはできません。'
    return {option,reason,use,recommended:option===best}
  })
}

function whyCut(v:View,a:Route){
  const t=a.cut?.option.tile
  if(!t||v.own.riichi)return
  const held=a.groups.flat().filter(p=>p.index!==undefined).map(p=>p.tile)
  const rest=[...v.own.tiles,...(v.own.draw?[v.own.draw]:[])]
  rest.splice(a.cut!.index,1)
  const same=(p:Tile)=>normal(t)===normal(p)
  const red=held.find(p=>isRed(p)&&same(p))
  if(red)return name(t)+'を切っても、同じ数字の'+name(red)+'を残せます。'
  if(a.article.name==='断幺九'&&edge(t))return name(t)+'はこの役に使えません。'
  if(a.article.name==='七対子'&&held.filter(same).length===2)
    return '同じ牌を3枚以上持っていても、七対子では1組にしかなりません。'
  if(!rest.some(same)){
    if(t[0]==='z')return name(t)+'は今1枚だけ。字牌は連番にできません。'
    if(!rest.some(p=>p[0]===t[0]&&Math.abs(rank(t)-rank(p))<=2))
      return name(t)+'の近くに、連番に使える同じ種類の牌がありません。'
    if(a.article.name==='七対子')return name(t)+'はまだ1枚。できているペアを残します。'
  }
  if(a.missing.length===1)return name(t)+'を切ると、あと1枚で上がれる形です。'
  if(held.some(same))return name(t)+'は、使う分を手元に残して1枚外せます。'
  return name(t)+'を外すと、この役に使う組を崩さずに進められます。'
}

function reasonFor(v:View,a:Route){
  const role=a.article.name
  const cut=a.cut?.option.tile
  if(v.own.riichi)return cut?'リーチ中は手を変えられません。引いた牌をそのまま切って待ちます。':'リーチ中です。今の形で待ちます。'
  if(a.declare)return '候補の牌を選び「リーチ」を押します。1,000点を出し、手を変えずに上がりを待ちます。'
  if(a.honor){
    const face=name(a.honor)
    const have=[...a.groups.flat().filter(p=>p.index!==undefined).map(p=>p.tile),...v.own.melds.flatMap(tiles)]
      .filter(t=>t===a.honor).length
    const both=role!=='役牌'&&v.seat===((v.dealer+Math.floor(v.number/4))%4)
    const focus=both?face+'は場風と自風の両方です。':''
    if(have>=3)return focus+face+'の組で役はできています。ほかの組とペアを完成させましょう。'
    if(!have)return focus+face+'を3枚そろえれば、役ができます。'
    return focus+face+'を'+have+'枚残し、あと'+(3-have)+'枚で同じ牌の3枚組を作ります。'
  }
  if(role==='断幺九'&&cut&&edge(cut))return '1・9と字牌を外して、2〜8の数字を残しましょう。'
  if(role==='七対子'){
    const pairs=a.groups.filter(g=>g.every(p=>p.index!==undefined)).length
    return (pairs?pairs+'組のペアを残し、':'')+'1枚だけの牌に同じ牌を重ねましょう。'
  }
  if(role.includes('九蓮宝燈'))return '同じ種類で1と9を3枚ずつ、2〜8を1枚ずつ。基本の13枚に同じ種類の1枚を足します。'
  if(role.startsWith('国士無双'))return '1・9と字牌を全13種類残し、そのうち1種類だけをペアにします。'
  const group=a.groups.find(g=>g.some(p=>p.index!==undefined)&&g.some(p=>p.index===undefined))
  if(!group)return a.article.rule+'。'
  const held=group.filter(p=>p.index!==undefined).map(p=>name(p.tile)).join('・')
  const need=group.filter(p=>p.index===undefined).map(p=>name(p.tile)).join('・')
  const kind=group.length===2?'ペア':normal(group[0].tile)===normal(group[1].tile)?'同じ牌の3枚組':'連番'
  return held+'を残し、'+need+'を加えると'+kind+'になります。'
}

// A legal discard can still end the round before the next draw.
// Only the public rivers, declared sets and riichi flags are needed.
function endsRound(v:View,o?:Option){
  const hands=v.hands.map((h,i)=>i===v.seat&&o?{...h,
    river:[...h.river,{tile:o.tile!}],riichi:o.type==='riichi'?1 as const:h.riichi
  }:h)
  return afterDiscard({hands,kans:v.indicators.length-1})
}

export function handGuide(v:View):Guide{
  if(v.result)return {routes:[]}
  const win=v.options.find(o=>o.type==='ron'||o.type==='tsumo')
  if(win)return {routes:[],win:{option:win,yaku:winningRoles(v,win),reason:specialReason(win)}}
  if(v.responding&&v.options.length)return {routes:[],calls:replies(v)}
  if(v.responding&&v.turn===v.seat&&v.last?.type==='riichi')
    return {routes:[],fallback:{reason:'リーチの返答待ちです。宣言が通れば、今の形を変えずに待ちます。',improve:[]}}
  if(v.responding&&v.turn===v.seat&&v.last?.type==='kakan')
    return {routes:[],fallback:{reason:'加槓の返答待ちです。新しい牌を引いた後に確認しましょう。',improve:[]}}

  const all=assess(v,'best')
  const rows=all.filter(c=>!endsRound(v,c.option)).map(c=>c.ready&&endsRound(v,c.ready)?{...c,ready:undefined}:c)
  const stop=rows.length?undefined:endsRound(v,all[0]?.option)
  const routes=stop?[]:handRoutes(v,rows).map(a=>({...a,reason:reasonFor(v,a),why:whyCut(v,a)}))
  const guide:Guide={routes}
  if(threats(v).length&&rows.length&&!v.own.riichi){
    const safe=rows.find(c=>c.safe)
    guide.guard=safe?{cut:position(v,safe.option),reason:'守るなら、リーチした全員がすでに切った牌です。その人たちにはロンされません。'}:
      {reason:'相手がリーチ中です。役を狙う牌でロンされることもあります。'}
  }
  if(!routes.length){
    const best=all.length?discardPlan(rows.length?rows:all).best:undefined
    const reason=stop?'ロンがなければ「'+stop+'」で流局です。この後に集める牌はありません。':
      !v.left?'山のツモは終了です。次に引く牌を前提にせず、流局に備えましょう。':
      v.own.riichi?'リーチ中は手を変えられません。今の待ちで上がれる牌が見込めません。':
      v.left<4&&best?'このまま順に進むと、次のツモは回ってきません。役がないとロンできないので、流局にも備えます。':
      v.left<8?'残りのツモが少ないので、遠い役よりもあと1枚の形を目指しましょう。':
      '今は役の完成例を絞れません。同じ牌や、同じ種類で数字の近い牌を残しましょう。'
    const {unseen}=handStock(v)
    const improve=best&&v.left&&!stop?best.improving.flatMap(t=>unseen.get(t)?.slice(0,1)??[]):[]
    guide.fallback={cut:best&&position(v,best.option),reason,improve}
  }
  return guide
}
