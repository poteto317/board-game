import M from '@kobalab/majiang-core'
import {canWaitAfter,type Option} from './actions.ts'
import {relative,seats,type Seat} from './model.ts'
import {shape} from './score.ts'
import {name,normal,isRed,rank,nextDora,edge,tiles,type Tile} from './tiles.ts'
import type {View} from './view.ts'

export type Advice={option:Option;reason:string;highlight:Tile[]}
export type Candidate={
  option:Option;distance:number;count:number;improving:Tile[]
  safe:boolean;keep:number;ready?:Option
}
export function visibleTiles(v:View){
  const result=[...v.own.tiles,...v.indicators]
  if(v.own.draw)result.push(v.own.draw)
  for(const h of v.hands){
    for(const d of h.river)if(!d.called)result.push(d.tile)
    for(const m of h.melds)result.push(...tiles(m))
  }
  // During the robbing window the added tile is public, but still in the
  // declarer's rack. After resolution the kan itself accounts for it.
  if(v.responding&&v.last?.type==='kakan'&&v.last.seat!==v.seat&&v.last.tile)result.push(v.last.tile)
  return result
}
export function visibleCounts(v:View){
  const counts=new Map<Tile,number>()
  for(const p of visibleTiles(v)){
    const tile=normal(p)
    counts.set(tile,(counts.get(tile)??0)+1)
  }
  return counts
}
export function valueHonor(v:View,t:Tile){
  return t[0]==='z'&&(rank(t)>=5||rank(t)===Math.floor(v.number/4)+1||rank(t)===relative(v.seat,v.dealer)+1)
}
export function threats(v:View):Seat[]{
  return seats.filter(s=>s!==v.seat&&v.hands[s].riichi>0)
}
const safeFor=(v:View,t:Tile,other:Seat[])=>other.length>0&&other.every(s=>v.hands[s].river.some(d=>normal(d.tile)===normal(t)))

function keepValue(v:View,t:Tile,all:Tile[]){
  let value=(isRed(t)?6:0)+(v.indicators.map(nextDora).includes(normal(t))?6:0)
  if(valueHonor(v,t))value+=1
  if(!edge(t))value+=1
  for(const u of all){
    if(u[0]!==t[0])continue
    const gap=Math.abs(rank(t)-rank(u))
    if(!gap)value+=3
    else if(t[0]!=='z'&&gap<=2)value+=gap===1?2:1
  }
  return value
}

// Enumerate tile *values* once. Players can select an identical tile in
// their hand or the draw, but these are equivalent for judging efficiency.
export function assess(v:View,depth:'shape'|'best'|'all'='all'):Candidate[]{
  const map=new Map<Tile,Option>()
  const ready=new Map<Tile,Option>()
  for(const o of v.options){
    if(o.type==='discard')map.set(o.tile!,o)
    if(o.type==='riichi')ready.set(o.tile!,o)
  }
  if(!map.size)return []
  const sh=shape(v.own),counts=visibleCounts(v),other=threats(v)
  const all=v.own.draw?[...v.own.tiles,v.own.draw]:v.own.tiles
  const candidates=Array.from(map,([tile,option])=>{
    const hand=sh.clone().dapai(tile)
    const distance=M.Util.xiangting(hand)
    const choice:Candidate={option,distance:distance===0&&!canWaitAfter(hand,v.own,tile)?1:distance,count:0,improving:[],
      keep:keepValue(v,tile,all),safe:safeFor(v,tile,other),ready:ready.get(tile)}
    return {choice,hand}
  })
  if(depth!=='shape'){
    const shortest=Math.min(...candidates.map(c=>c.choice.distance))
    for(const {hand,choice} of candidates){
      if(depth==='best'&&choice.distance!==shortest)continue
      for(const t of M.Util.tingpai(hand)??[]){
        const n=4-(counts.get(t)??0)
        if(n>0){choice.improving.push(t);choice.count+=n}
      }
    }
  }
  return candidates.map(x=>x.choice).sort((a,b)=>a.distance-b.distance||b.count-a.count||a.keep-b.keep)
}

// safeFor is true only against an actual riichi. Use the same priority for
// advice, a strong opponent, practice grading and the player's commentary.
export function discardPlan(candidates:Candidate[]){
  const fastest=candidates[0]
  const safe=candidates.find(c=>c.safe)
  return safe&&fastest.distance>=2?{best:safe,defend:true}:{best:fastest,defend:false}
}

export function callOption(v:View):Option{
  const pass=v.options.find(o=>o.type==='pass')!
  const hand=shape(v.own)
  const progress=M.Util.xiangting(hand)
  const exposed=v.own.melds.flatMap(tiles)
  const guaranteed=v.own.melds.some(m=>valueHonor(v,tiles(m)[0]))
  const simple=[...v.own.tiles,...exposed].every(t=>!edge(t))
  for(const o of v.options){
    if(o.type==='pon'&&valueHonor(v,o.tile!))return o
  }
  if(threats(v).length)return pass
  for(const o of v.options){
    if(!o.meld||!o.tile||!(guaranteed||simple&&!edge(o.tile)))continue
    if(o.type==='kan'||M.Util.xiangting(hand.clone().fulou(o.meld))<progress)return o
  }
  return pass
}

export function special(v:View){
  const win=v.options.find(o=>o.type==='ron'||o.type==='tsumo')
  if(win)return win
  if(v.responding)return callOption(v)
  const kan=v.options.find(o=>o.type==='ankan'||o.type==='kakan')
  if(kan&&threats(v).length===0&&
    M.Util.xiangting(shape(v.own).gang(kan.meld!))<=M.Util.xiangting(shape(v.own)))return kan
}

export const distanceText=(n:number)=>n===0?'テンパイ':n===1?'あと1手でテンパイ':'テンパイまで最短'+n+'手'
export const widthText=(c:Candidate)=>c.count?
  (c.distance?'手が進む牌':'待ち牌')+'は'+c.improving.length+'種類。見えていない分は最大'+c.count+'枚です。':
  '手が進む牌はすべて見えています。'
export function specialReason(o:Option){
  switch(o.type){
    case 'tsumo':return '引いた牌で役のある形が完成しています。ツモを宣言して上がれます。'
    case 'ron':return '相手の牌で役のある形が完成します。フリテンでもないのでロンできます。'
    case 'pass':return 'ここでは鳴かずに進めましょう。役を失ったり、手の組み替えが難しくなったりするのを避けます。'
    case 'kan':case 'ankan':case 'kakan':return '同じ牌4枚を1組にして、代わりの1枚を引きます。ドラが増えるのは全員です。'
    case 'chi':return '上家の牌を使って連続した3枚を作り、手を進められます。'
    case 'pon':return '同じ牌を3枚そろえて、1組を完成できます。'
    case 'abort':return '最初に端の牌と字牌が9種類以上あるので、流局を選べます。'
    default:return ''
  }
}
export function advise(v:View):Advice{
  if(!v.options.length)throw new Error('手番外です')
  const o=special(v)
  if(o)return {option:o,reason:o.type==='pon'&&valueHonor(v,o.tile!)?'役牌を3枚そろえると、それだけで1翻の役になります。':specialReason(o),
    highlight:o.meld?tiles(o.meld):o.tile?[o.tile]:[]}
  const rows=assess(v,'best')
  const {best:c,defend}=discardPlan(rows),tile=c.option.tile!
  const reason=v.own.riichi?'リーチ中は手を変えられません。引いた牌をそのまま切ります。':
    defend?'リーチした相手がすでに切った「現物」です。その相手にはロンされません。':
    (c.ready?'リーチで役を確保できます。':'')+name(tile)+'を切ると'+distanceText(c.distance)+'。'+widthText(c)
  return {option:c.ready??c.option,reason,highlight:[tile]}
}
