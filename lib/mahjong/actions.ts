import M from '@kobalab/majiang-core'
import {direction,firstTurn,remaining,seats,type Hand,type Round,type Seat} from './model.ts'
import {normal,tiles,type Tile} from './tiles.ts'
import {rule,score,shape} from './score.ts'

export const actionNames={
  discard:'打牌',riichi:'リーチ',chi:'チー',pon:'ポン',kan:'大明槓',ankan:'暗槓',kakan:'加槓',
  ron:'ロン',tsumo:'ツモ',pass:'見送り',abort:'九種九牌'
}
export type ActionType=keyof typeof actionNames
export type Option={type:ActionType;key:string;tile?:Tile;drawn?:boolean;meld?:string}
export const meldTiles=(m:string)=>tiles(m)
export const isClosed=(h:Pick<Hand,'melds'>)=>h.melds.every(m=>!/[+=-]/.test(m))

// Only one's own hand (including melds) can make a wait impossible for
// tenpai. Four visible copies in rivers or opponents' melds still count.
function ownsFour(h:Hand,tile:Tile,discard?:Tile){
  const target=normal(tile)
  let n=h.draw&&normal(h.draw)===target?1:0
  if(discard&&normal(discard)===target)n--
  for(const t of h.tiles)if(normal(t)===target)n++
  for(const m of h.melds)for(const t of tiles(m))if(normal(t)===target)n++
  return n>=4
}
function possibleWaits(sh:ReturnType<typeof shape>,h:Hand,discard?:Tile){
  return (M.Util.tingpai(sh)??[]).filter(t=>!ownsFour(h,t,discard))
}
export function canWaitAfter(sh:ReturnType<typeof shape>,h:Hand,discard:Tile){
  return !h.melds.length||possibleWaits(sh,h,discard).length>0
}
export function waits(h:Hand){
  if(h.draw||h.tiles.length%3!==1)return []
  const sh=shape(h)
  return M.Util.xiangting(sh)===0?possibleWaits(sh,h):[]
}
export function furiten(h:Hand,w=waits(h)){
  return h.blocked||h.river.some(d=>w.includes(normal(d.tile)))
}
export function completes(h:Hand,tile:Tile){
  if(ownsFour(h,tile))return false
  return M.Util.xiangting(shape(h).zimo(tile))===-1
}

const call=(type:ActionType,meld:string,tile:Tile):Option=>({key:type+':'+meld,type,meld,tile})
type OpenTable={kans:number;hands:Pick<Hand,'river'|'melds'|'riichi'>[]}

export function afterDiscard(r:OpenTable){
  const first=r.hands[0].river[0]?.tile
  if(first&&/^z[1-4]$/.test(first)&&r.hands.every(h=>!h.melds.length&&h.river.length===1&&h.river[0].tile===first))return '四風連打'
  if(r.hands.every(h=>h.riichi))return '四家立直'
  if(splitFourKans(r))return '四槓散了'
}

export function splitFourKans(r:OpenTable){
  return r.kans===4&&!r.hands.some(h=>h.melds.filter(m=>tiles(m).length===4).length===4)
}
function replies(r:Round,seat:Seat):Option[]{
  const p=r.pending
  if(!p||seat===r.turn||p.answers[seat]!==null)return []
  const h=r.hands[seat],sh=shape(h),left=remaining(r)
  const result:Option[]=[]
  if(!h.blocked&&completes(h,p.tile)&&!furiten(h)&&score(r,seat,p.tile))
    result.push({key:'ron',type:'ron',tile:p.tile})
  if(!p.added&&left>0&&!h.riichi&&!splitFourKans(r)){
    const tile=p.tile+direction(r.turn,seat)
    for(const m of M.Game.get_gang_mianzi(rule,sh,tile,left,r.kans)??[])result.push(call('kan',m,p.tile))
    for(const m of M.Game.get_peng_mianzi(rule,sh,tile,left)??[])result.push(call('pon',m,p.tile))
    for(const m of M.Game.get_chi_mianzi(rule,sh,tile,left)??[])result.push(call('chi',m,p.tile))
  }
  if(result.length)result.push({key:'pass',type:'pass'})
  return result
}
function legalKan(h:Hand,meld:string){
  if(!h.riichi)return true
  const before=waits({...h,draw:undefined})
  const after=possibleWaits(shape(h).gang(meld),h)
  return before.length===after.length&&before.every(t=>after.includes(t))
}
export function choices(r:Round,seat:Seat):Option[]{
  if(r.result)return []
  if(r.pending)return replies(r,seat)
  if(seat!==r.turn)return []
  const h=r.hands[seat],sh=shape(h),left=remaining(r)
  const result:Option[]=[]
  if(h.draw&&M.Util.xiangting(sh)===-1&&score(r,seat))
    result.push({key:'tsumo',type:'tsumo',tile:h.draw})
  if(M.Game.allow_pingju(rule,sh,firstTurn(r,seat)))result.push({key:'abort',type:'abort'})
  for(const m of M.Game.get_gang_mianzi(rule,sh,null,left,r.kans)??[]){
    if(!legalKan(h,m))continue
    const added=/[+=-]/.test(m)
    result.push(call(added?'kakan':'ankan',m,m[0]+m[m.length-1]))
  }
  const ready=M.Game.allow_lizhi(rule,sh,null,left,r.points[seat])||[]
  for(const d of M.Game.get_dapai(rule,sh)??[]){
    const info={tile:d.slice(0,2),drawn:d.endsWith('_')}
    // Some versions of the core also return a hand discard for an identical
    // drawn five. Require that the hand really contains that colour.
    if(!info.drawn&&!h.tiles.includes(info.tile))continue
    result.push({key:'discard:'+d,type:'discard',...info})
    if(ready.includes(d)&&canWaitAfter(sh.clone().dapai(d),h,info.tile)){
      result.push({key:'riichi:'+d,type:'riichi',...info})
    }
  }
  return result
}

export function actors(r:Round):Seat[]{
  if(r.result)return []
  const p=r.pending
  return p?seats.filter(s=>p.answers[s]===null):[r.turn]
}
