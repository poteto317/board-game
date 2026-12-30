import {
  cardLabel,cardOf,colorNames,deckSize,handPoints,isCardId,isColor,isNumberCard,isWild,sortHand,type Color
} from './cards.ts'

export class InvalidMove extends Error{}
export type Move=
  |{key:'play';card:number;color?:Color;uno?:boolean}
  |{key:'draw'}
  |{key:'pass'}
  |{key:'catch'}
export type LogEntry={seq:number;seat:number;text:string;card?:number;color?:Color}
export type Standing={seat:number;cards:number;points:number;resigned:boolean}
export type Match={
  count:number;starter:number;turn:number;direction:1|-1
  hands:number[][];deck:number[];discard:number[]
  topCard:number;activeColor:Color
  pendingDraw:number|null;unoExposed:number|null
  consecutivePasses:number;ply:number
  resigned:number[]
  winner:number|null;draw:boolean;abandoned:boolean
  order:number[]|null;winScore:number
  log:LogEntry[];seq:number
}
export type UnoView={
  count:number;seat:number;turn:number;direction:1|-1
  hand:number[];counts:number[];deckCount:number
  topCard:number;activeColor:Color
  pendingDraw:number|null;unoExposed:number|null
  consecutivePasses:number;ply:number
  resigned:number[]
  winner:number|null;draw:boolean;abandoned:boolean
  order:number[]|null;winScore:number;scores:number[]
  log:LogEntry[]
  standings:Standing[]|null
}

export function validCount(n:unknown):n is 2|3|4{
  return n===2||n===3||n===4
}
export function validMove(value:unknown):value is Move{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const m=value as Record<string,unknown>
  const keys=Object.keys(m)
  if(m.key==='draw'||m.key==='pass'||m.key==='catch')return keys.length===1
  if(m.key==='play'){
    if(!isCardId(m.card))return false
    if(m.color!==undefined&&!isColor(m.color))return false
    if(m.uno!==undefined&&typeof m.uno!=='boolean')return false
    return keys.every(k=>k==='key'||k==='card'||k==='color'||k==='uno')
  }
  return false
}
function shuffle(list:number[],random:()=>number){
  const copy=[...list]
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    const tmp=copy[i]
    copy[i]=copy[j]
    copy[j]=tmp
  }
  return copy
}
export function activeSeats(m:{count:number;resigned:readonly number[]}):number[]{
  const out:number[]=[]
  for(let i=0;i<m.count;i++)if(!m.resigned.includes(i))out.push(i)
  return out
}
function nextActive(count:number,resigned:readonly number[],from:number,direction:1|-1,steps=1){
  let seat=from
  for(let s=0;s<steps;s++){
    for(let i=0;i<count;i++){
      seat=(seat+direction+count)%count
      if(!resigned.includes(seat))break
    }
  }
  return seat
}
function nextTurnAfterPlay(count:number,resigned:readonly number[],seat:number,direction:1|-1,id:number){
  const active=activeSeats({count,resigned})
  const {kind}=cardOf(id)
  if(kind==='skip'||kind==='draw2'||kind==='wild4')return nextActive(count,resigned,seat,direction,2)
  if(kind==='reverse'){
    if(active.length<=2)return seat
    const flipped:1|-1=direction===1?-1:1
    return nextActive(count,resigned,seat,flipped,1)
  }
  return nextActive(count,resigned,seat,direction,1)
}

export function deal(
  count:number,
  starter=0,
  random:()=>number=Math.random,
  preset?:Partial<Pick<Match,'hands'|'deck'|'discard'|'topCard'|'activeColor'|'turn'|'direction'>>
):Match{
  if(!validCount(count))throw new RangeError('Invalid player count')
  const start=((starter%count)+count)%count
  if(preset){
    const topCard=preset.topCard??0
    const activeColor=preset.activeColor??cardOf(topCard).color??'red'
    return {
      count,starter:start,turn:preset.turn??start,direction:preset.direction??1,
      hands:(preset.hands??Array.from({length:count},()=>[])).map(h=>[...h]),
      deck:[...(preset.deck??[])],discard:[...(preset.discard??[])],
      topCard,activeColor,pendingDraw:null,unoExposed:null,consecutivePasses:0,ply:0,
      resigned:[],winner:null,draw:false,abandoned:false,order:null,winScore:0,
      log:[],seq:0
    }
  }
  const full=shuffle(Array.from({length:deckSize},(_,i)=>i),random)
  const hands=Array.from({length:count},()=>full.splice(0,7))
  let topIndex=full.findIndex(isNumberCard)
  if(topIndex<0)topIndex=0
  const [topCard]=full.splice(topIndex,1)
  const deck=shuffle(full,random)
  const activeColor=cardOf(topCard).color??'red'
  return {
    count,starter:start,turn:start,direction:1,
    hands,deck,discard:[],topCard,activeColor,
    pendingDraw:null,unoExposed:null,consecutivePasses:0,ply:0,
    resigned:[],winner:null,draw:false,abandoned:false,order:null,winScore:0,
    log:[{seq:1,seat:start,text:'最初の場札は '+cardLabel(topCard),card:topCard,color:activeColor}],seq:1
  }
}

export function canPlayCard(hand:readonly number[],topCard:number,activeColor:Color,id:number):boolean{
  const card=cardOf(id)
  if(card.kind==='wild4')return !hand.some(c=>cardOf(c).color===activeColor)
  if(card.kind==='wild')return true
  return card.color===activeColor||card.kind===cardOf(topCard).kind
}
export function playableCards(v:Pick<UnoView,'hand'|'topCard'|'activeColor'|'pendingDraw'>):number[]{
  if(v.pendingDraw!==null){
    return canPlayCard(v.hand,v.topCard,v.activeColor,v.pendingDraw)?[v.pendingDraw]:[]
  }
  return v.hand.filter(id=>canPlayCard(v.hand,v.topCard,v.activeColor,id))
}
export function needsUnoCall(
  count:number,resigned:readonly number[],seat:number,handLength:number,pendingDraw:number|null,id:number
):boolean{
  const postLength=id===pendingDraw?handLength:handLength-1
  if(postLength!==1)return false
  // next === seat occurs only on 2-active reverse or single active seat, so direction 1 is symmetric.
  const next=nextTurnAfterPlay(count,resigned,seat,1,id)
  return next!==seat
}

function drawCards(sourceDeck:readonly number[],sourceDiscard:readonly number[],n:number,random:()=>number){
  let deck=[...sourceDeck]
  let discard=[...sourceDiscard]
  const drawn:number[]=[]
  for(let i=0;i<n;i++){
    if(deck.length===0&&discard.length>0){
      deck=shuffle(discard,random)
      discard=[]
    }
    if(deck.length===0)break
    const [card,...rest]=deck
    deck=rest
    drawn.push(card)
  }
  return {drawn,deck,discard}
}
function sortedActive(hands:number[][],active:number[]){
  return [...active].sort((a,b)=>hands[a].length-hands[b].length||handPoints(hands[a])-handPoints(hands[b])||a-b)
}
function appendLog(log:LogEntry[],seq:number,entry:Omit<LogEntry,'seq'>){
  const next=[...log,{...entry,seq:seq+1}]
  return {log:next.length>20?next.slice(next.length-20):next,seq:seq+1}
}
function finishByAllPass(m:Match):Match{
  const active=activeSeats(m)
  const sorted=sortedActive(m.hands,active)
  const top=sorted[0]
  const topLen=m.hands[top].length,topPts=handPoints(m.hands[top])
  const tied=sorted.filter(s=>m.hands[s].length===topLen&&handPoints(m.hands[s])===topPts)
  const order=[...sorted,...[...m.resigned].reverse()]
  if(tied.length>1){
    const logged=appendLog(m.log,m.seq,{seat:top,text:'全員パスで引き分けになりました'})
    return {...m,winner:null,draw:true,abandoned:false,order,winScore:0,unoExposed:null,pendingDraw:null,...logged}
  }
  const winScore=active.filter(s=>s!==top).reduce((sum,s)=>sum+handPoints(m.hands[s]),0)
  const logged=appendLog(m.log,m.seq,{seat:top,text:'全員パスで手札が最も少なく勝利しました'})
  return {...m,winner:top,draw:false,abandoned:false,order,winScore,unoExposed:null,pendingDraw:null,...logged}
}

function applyCatch(m:Match,seat:number,random:()=>number):Match{
  if(m.unoExposed===null||m.unoExposed===seat||m.resigned.includes(m.unoExposed)||m.pendingDraw!==null)throw new InvalidMove('Nothing to catch')
  const {drawn:penalty,deck,discard}=drawCards(m.deck,m.discard,2,random)
  const hands=m.hands.map((h,i)=>i===m.unoExposed?[...h,...penalty]:[...h])
  const logged=appendLog(m.log,m.seq,{seat,text:'UNO忘れを指摘！ +'+penalty.length+'枚'})
  return {...m,hands,deck,discard,unoExposed:null,ply:m.ply+1,...logged}
}

function applyPass(m:Match,seat:number):Match{
  if(m.pendingDraw===null)throw new InvalidMove('No drawn card to pass')
  const hands=m.hands.map((h,i)=>i===seat?[...h,m.pendingDraw!]:[...h])
  const turn=nextActive(m.count,m.resigned,seat,m.direction,1)
  const logged=appendLog(m.log,m.seq,{seat,text:'引いた札を手札に加えました'})
  return {...m,hands,pendingDraw:null,unoExposed:null,turn,ply:m.ply+1,...logged}
}

function applyDraw(m:Match,seat:number,random:()=>number):Match{
  if(m.pendingDraw!==null)throw new InvalidMove('Resolve pending draw first')
  const {drawn,deck,discard}=drawCards(m.deck,m.discard,1,random)
  const hands=m.hands.map(h=>[...h])
  const ply=m.ply+1
  if(drawn.length===0){
    const consecutivePasses=m.consecutivePasses+1
    const next={...m,hands,deck,discard,unoExposed:null,consecutivePasses,turn:nextActive(m.count,m.resigned,seat,m.direction,1),ply,
      ...appendLog(m.log,m.seq,{seat,text:'山札がなくパスしました'})}
    return consecutivePasses>=activeSeats(next).length?finishByAllPass(next):next
  }
  const card=drawn[0]
  const logged=appendLog(m.log,m.seq,{seat,text:'山札から1枚引きました'})
  if(canPlayCard(hands[seat],m.topCard,m.activeColor,card)){
    return {...m,hands,deck,discard,pendingDraw:card,unoExposed:null,consecutivePasses:0,ply,...logged}
  }
  const nextHands=hands.map((h,i)=>i===seat?[...h,card]:h)
  const turn=nextActive(m.count,m.resigned,seat,m.direction,1)
  return {...m,hands:nextHands,deck,discard,pendingDraw:null,unoExposed:null,consecutivePasses:0,turn,ply,...logged}
}

function applyCardEffect(
  m:Match,seat:number,card:number,activeColor:Color,active:readonly number[],
  sourceHands:readonly (readonly number[])[],sourceDeck:readonly number[],sourceDiscard:readonly number[],random:()=>number
){
  const info=cardOf(card)
  let hands=sourceHands.map(h=>[...h])
  let deck=[...sourceDeck]
  let discard=[...sourceDiscard]
  let direction=m.direction
  let turn=nextActive(m.count,m.resigned,seat,direction,1)
  let note=cardLabel(card)+(isWild(card)?'（'+colorNames[activeColor]+'）':'')
  if(info.kind==='skip'){
    turn=nextActive(m.count,m.resigned,seat,direction,2)
  }else if(info.kind==='reverse'){
    if(active.length<=2){
      turn=seat
    }else{
      direction=direction===1?-1:1
      turn=nextActive(m.count,m.resigned,seat,direction,1)
    }
  }else if(info.kind==='draw2'||info.kind==='wild4'){
    const victim=nextActive(m.count,m.resigned,seat,direction,1)
    const countToDraw=info.kind==='draw2'?2:4
    const res=drawCards(deck,discard,countToDraw,random)
    deck=res.deck
    discard=res.discard
    hands=hands.map((h,i)=>i===victim?[...h,...res.drawn]:h)
    note+=' → +'+res.drawn.length+'枚'
    turn=nextActive(m.count,m.resigned,victim,direction,1)
  }
  return {hands,deck,discard,direction,turn,note}
}

function finishByWin(
  m:Match,seat:number,card:number,activeColor:Color,direction:1|-1,note:string,
  active:number[],hands:number[][],deck:number[],discard:number[]
):Match{
  const rest=sortedActive(hands,active.filter(s=>s!==seat))
  const order=[seat,...rest,...[...m.resigned].reverse()]
  const winScore=rest.reduce((sum,s)=>sum+handPoints(hands[s]),0)
  const logged=appendLog(m.log,m.seq,{seat,text:note+' で上がり！',card,color:activeColor})
  return {
    ...m,hands,deck,discard,topCard:card,activeColor,direction,pendingDraw:null,unoExposed:null,
    consecutivePasses:0,turn:seat,ply:m.ply+1,winner:seat,draw:false,abandoned:false,order,winScore,...logged
  }
}

function applyPlay(m:Match,seat:number,move:Extract<Move,{key:'play'}>,random:()=>number):Match{
  const {card,color,uno}=move
  const fromPending=m.pendingDraw!==null
  if(fromPending){
    if(card!==m.pendingDraw)throw new InvalidMove('Must play drawn card or pass')
  }else if(!m.hands[seat].includes(card)){
    throw new InvalidMove('Card not in hand')
  }
  const info=cardOf(card)
  if(isWild(card)){
    if(!color||!isColor(color))throw new InvalidMove('Wild card requires color')
  }else if(color!==undefined){
    throw new InvalidMove('Color is only allowed for wild cards')
  }
  if(!canPlayCard(m.hands[seat],m.topCard,m.activeColor,card))throw new InvalidMove('Card cannot be played')

  const preHandLen=m.hands[seat].length
  const postHands=fromPending?m.hands.map(h=>[...h]):m.hands.map((h,i)=>i===seat?h.filter(c=>c!==card):[...h])
  const postDiscard=[...m.discard,m.topCard]
  const activeColor=isWild(card)?color!:info.color!
  const active=activeSeats(m)
  const effect=applyCardEffect(m,seat,card,activeColor,active,postHands,m.deck,postDiscard,random)
  if(effect.hands[seat].length===0){
    return finishByWin(m,seat,card,activeColor,effect.direction,effect.note,active,effect.hands,effect.deck,effect.discard)
  }

  let note=effect.note
  let unoExposed:number|null=null
  if(needsUnoCall(m.count,m.resigned,seat,preHandLen,m.pendingDraw,card)){
    if(uno===true)note+=' ・ UNO!'
    else unoExposed=seat
  }
  const logged=appendLog(m.log,m.seq,{seat,text:note,card,color:activeColor})
  return {
    ...m,hands:effect.hands,deck:effect.deck,discard:effect.discard,topCard:card,activeColor,
    direction:effect.direction,pendingDraw:null,unoExposed,
    consecutivePasses:0,turn:effect.turn,ply:m.ply+1,...logged
  }
}

export function step(m:Match,seat:number,move:Move,random:()=>number=Math.random):Match{
  if(m.order||!validMove(move)||seat!==m.turn||m.resigned.includes(seat))throw new InvalidMove('Invalid turn or move')
  if(move.key==='catch')return applyCatch(m,seat,random)
  if(move.key==='pass')return applyPass(m,seat)
  if(move.key==='draw')return applyDraw(m,seat,random)
  return applyPlay(m,seat,move,random)
}

export function resignMatch(m:Match,seat:number,activeHumans:readonly number[]):Match{
  if(m.order||!Number.isInteger(seat)||seat<0||seat>=m.count||m.resigned.includes(seat))throw new InvalidMove('Cannot resign')
  const resigned=[...m.resigned,seat]
  const reversedResigned=[...resigned].reverse()
  if(m.count===2){
    const other=seat===0?1:0
    const hands=m.hands.map(h=>[...h])
    let deck=[...m.deck]
    if(m.pendingDraw!==null){
      if(m.turn===seat)deck=[...deck,m.pendingDraw]
      else hands[m.turn].push(m.pendingDraw)
    }
    const logged=appendLog(m.log,m.seq,{seat,text:'投了しました'})
    return {
      ...m,hands,deck,pendingDraw:null,unoExposed:null,resigned,turn:other,ply:m.ply+1,
      winner:other,draw:false,abandoned:false,order:[other,seat],winScore:0,...logged
    }
  }
  const hands=m.hands.map(h=>[...h])
  const returned=[...hands[seat],...(m.turn===seat&&m.pendingDraw!==null?[m.pendingDraw]:[])]
  hands[seat]=[]
  const deck=[...m.deck,...returned]
  const pendingDraw=m.turn===seat?null:m.pendingDraw
  const unoExposed=m.unoExposed===seat||m.turn===seat?null:m.unoExposed
  const turn=m.turn===seat?nextActive(m.count,resigned,seat,m.direction,1):m.turn
  const ply=m.ply+1
  const active=activeSeats({count:m.count,resigned})
  const remainingHumans=activeHumans.filter(h=>h!==seat&&!resigned.includes(h))
  const consecutivePasses=returned.length>0?0:m.consecutivePasses
  const next:Match={...m,hands,deck,pendingDraw,unoExposed,resigned,consecutivePasses,turn,ply,...appendLog(m.log,m.seq,{seat,text:'投了しました'})}
  // Termination order: (1) zero active humans (abandoned) -> (2) single active seat -> (3) all-pass.
  if(remainingHumans.length===0){
    const closedHands=hands.map(h=>[...h])
    if(next.pendingDraw!==null)closedHands[next.turn].push(next.pendingDraw)
    const order=[...sortedActive(closedHands,active),...reversedResigned]
    return {...next,hands:closedHands,abandoned:true,winner:null,draw:false,winScore:0,order,pendingDraw:null,unoExposed:null}
  }
  if(active.length===1){
    const closedHands=hands.map(h=>[...h])
    if(next.pendingDraw!==null)closedHands[next.turn].push(next.pendingDraw)
    return {...next,hands:closedHands,winner:active[0],draw:false,abandoned:false,winScore:0,order:[active[0],...reversedResigned],pendingDraw:null,unoExposed:null}
  }
  if(next.consecutivePasses>=active.length){
    return finishByAllPass(next)
  }
  return next
}

export function standingLabel(v:Pick<UnoView,'draw'|'standings'>,row:Standing,index:number):string{
  if(row.resigned)return '投了'
  const top=v.standings?.[0]
  if(v.draw&&top&&row.cards===top.cards&&row.points===top.points)return '1位'
  return (index+1)+'位'
}
export function placeOf(m:Pick<Match,'order'|'resigned'|'draw'|'hands'>,seat:number):number|null{
  if(!m.order||m.resigned.includes(seat))return null
  const idx=m.order.indexOf(seat)
  if(idx<0)return null
  if(m.draw){
    const top=m.order[0]
    if(m.hands[seat].length===m.hands[top].length&&handPoints(m.hands[seat])===handPoints(m.hands[top]))return 1
  }
  return idx+1
}
export function scoreOf(m:Pick<Match,'winner'|'winScore'|'resigned'>,seat:number):number{
  if(m.winner===null||m.resigned.includes(seat)||seat!==m.winner)return 0
  return m.winScore
}

export function view(m:Match,seat:number):UnoView{
  const over=m.order!==null
  const standings=over?m.order!.map(s=>({seat:s,cards:m.hands[s].length,points:handPoints(m.hands[s]),resigned:m.resigned.includes(s)})):null
  const scores=over?Array.from({length:m.count},(_,s)=>scoreOf(m,s)):Array(m.count).fill(0)
  return {
    count:m.count,seat,turn:m.turn,direction:m.direction,
    hand:sortHand(m.hands[seat]),counts:m.hands.map(h=>h.length),deckCount:m.deck.length,
    topCard:m.topCard,activeColor:m.activeColor,
    pendingDraw:m.turn===seat?m.pendingDraw:null,unoExposed:m.unoExposed,
    consecutivePasses:m.consecutivePasses,ply:m.ply,
    resigned:[...m.resigned],winner:m.winner,draw:m.draw,abandoned:m.abandoned,
    order:m.order?[...m.order]:null,winScore:over?m.winScore:0,scores,
    log:m.log.map(entry=>({...entry})),standings
  }
}
