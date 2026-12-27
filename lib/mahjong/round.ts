import {choices,completes,splitFourKans,waits,type Option} from './actions.ts'
import {firstTurn,remaining,seatAt,seats,type Pending,type Round,type Seat} from './model.ts'
import {score} from './score.ts'
import {sorted,tiles,type Tile} from './tiles.ts'

export class InvalidMahjong extends Error {}
const zeros=()=>[0,0,0,0]

function copy(r:Round):Round{
  return {...r,points:r.points.slice(),hands:r.hands.map(h=>({...h,tiles:h.tiles.slice(),
    melds:h.melds.slice(),river:h.river.slice()})),pending:r.pending?{...r.pending,answers:r.pending.answers.slice()}:undefined}
}
function remove(hand:Tile[],tile:Tile){
  const index=hand.indexOf(tile)
  if(index<0)throw new InvalidMahjong()
  hand.splice(index,1)
}
function cancelIppatsu(r:Round){
  for(const h of r.hands)h.ippatsu=false
}
function draw(r:Round,seat:Seat,kan=false){
  const h=r.hands[seat]
  if(remaining(r)<1||kan&&r.kans>=4)throw new InvalidMahjong()
  r.turn=seat
  r.rinshan=kan
  if(!h.riichi)h.blocked=false
  h.draw=kan?r.wall[135-r.kans++]:r.wall[r.cursor++]
}

function win(r:Round,seat:Seat,ron?:Tile){
  const win=score(r,seat,ron)
  if(!win)throw new InvalidMahjong()
  delete r.pending
  r.sticks=0
  r.points=r.points.map((x,i)=>x+win.delta[i])
  r.result={reason:ron?'ロン':'ツモ',win,delta:win.delta}
  r.last={seat,type:ron?'ron':'tsumo',tile:win.tile}
}
function abort(r:Round,reason:string){
  r.result={reason,delta:zeros()}
}
function exhaust(r:Round){
  const tenpai=seats.filter(s=>waits(r.hands[s]).length>0)
  const count=tenpai.length
  const delta=count===0||count===4?zeros():seats.map(s=>tenpai.includes(s)?3000/count:-3000/(4-count))
  r.points=r.points.map((p,i)=>p+delta[i])
  r.result={reason:'荒牌流局',delta,tenpai}
}
function afterDiscard(r:Round){
  const first=r.hands[0].river[0]?.tile
  if(first&&/^z[1-4]$/.test(first)&&r.hands.every(h=>!h.melds.length&&h.river.length===1&&h.river[0].tile===first))return '四風連打'
  if(r.hands.every(h=>h.riichi))return '四家立直'
  if(splitFourKans(r))return '四槓散了'
}

function takeMeld(r:Round,s:Seat,p:Pending,key:string){
  const [type,meld]=key.split(':')
  const from=r.hands[r.turn].river
  const h=r.hands[s]
  from[from.length-1]={...from[from.length-1],called:true}
  h.tiles.push(p.tile)
  for(const tile of tiles(meld))remove(h.tiles,tile)
  h.melds.push(meld)
  r.last={seat:s,type,tile:p.tile,meld}
  r.turn=s
  cancelIppatsu(r)
  if(type==='kan')draw(r,s,true)
}
function ownKan(r:Round,meld:string,added:boolean){
  const h=r.hands[r.turn]
  if(!h.draw)throw new InvalidMahjong()
  h.tiles.push(h.draw)
  delete h.draw
  if(added){
    const index=h.melds.indexOf(meld.slice(0,-1))
    if(index<0)throw new InvalidMahjong()
    h.melds[index]=meld
    remove(h.tiles,meld[0]+meld[meld.length-1])
  }else{
    for(const tile of tiles(meld))remove(h.tiles,tile)
    h.melds.push(meld)
  }
  h.tiles=sorted(h.tiles)
  cancelIppatsu(r)
  draw(r,r.turn,true)
}

// All eligible seats answer the same discard. The priority is independent of
// network arrival order. The declarer's stick is paid only when no one won.
function resolve(r:Round){
  const p=r.pending!
  if(p.answers.includes(null))return
  const order=[1,2,3].map(i=>seatAt(r.turn+i))
  const winner=order.find(s=>p.answers[s]==='ron')
  if(winner!==undefined)return win(r,winner,p.tile)
  for(const s of order){
    const h=r.hands[s]
    if(!h.blocked&&completes(h,p.tile))h.blocked=true
  }
  delete r.pending
  if(p.added)return ownKan(r,p.added,true)
  if(p.riichi){
    const h=r.hands[r.turn]
    h.riichi=p.riichi
    h.ippatsu=true
    r.points[r.turn]-=1000
    r.sticks++
  }
  const reason=afterDiscard(r)
  if(reason)return abort(r,reason)
  const caller=order.find(s=>/^(pon|kan):/.test(p.answers[s]!))??order.find(s=>p.answers[s]!.startsWith('chi:'))
  if(caller!==undefined)return takeMeld(r,caller,p,p.answers[caller]!)
  if(!remaining(r))return exhaust(r)
  draw(r,seatAt(r.turn+1))
}
function offer(r:Round,offer:Omit<Pending,'answers'>){
  const p:Pending={...offer,answers:seats.map(()=>null)}
  r.pending=p
  for(const seat of seats)if(!choices(r,seat).length)p.answers[seat]=''
  resolve(r)
}
function discard(r:Round,o:Option){
  const h=r.hands[r.turn],tile=o.tile!
  const riichi=o.type==='riichi'?(firstTurn(r,r.turn)?2:1):undefined
  if(!o.drawn){
    remove(h.tiles,tile)
    if(h.draw)h.tiles=sorted([...h.tiles,h.draw])
  }
  delete h.draw
  h.ippatsu=false
  if(!h.riichi)h.blocked=false
  h.river.push({tile,drawn:o.drawn,riichi:!!riichi})
  r.rinshan=false
  offer(r,{tile,riichi})
}

export function apply(round:Round,seat:Seat,key:string):Round{
  if(round.result||!seats.includes(seat))throw new InvalidMahjong()
  if(key==='resign'){
    const r=copy(round)
    delete r.pending
    r.result={reason:'投了',delta:zeros(),quit:seat}
    r.last={seat,type:'resign'}
    return r
  }
  const o=choices(round,seat).find(x=>x.key===key)
  if(!o)throw new InvalidMahjong()
  const r=copy(round)
  if(r.pending){
    r.pending.answers[seat]=key
    resolve(r)
  }else{
    r.last={seat,type:o.type,tile:o.tile,meld:o.meld}
    switch(o.type){
      case 'tsumo':win(r,seat);break
      case 'abort':abort(r,'九種九牌');break
      case 'ankan':ownKan(r,o.meld!,false);break
      case 'kakan':offer(r,{tile:o.tile!,added:o.meld});break
      case 'discard':case 'riichi':discard(r,o);break
      default:throw new InvalidMahjong()
    }
  }
  return r
}
