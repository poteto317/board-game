import type {Level} from '../cpu/level.ts'
import {cardOf,cardPoints,colors,isWild,type Color} from './cards.ts'
import {needsUnoCall,playableCards,type Move,type UnoView} from './game.ts'

const callRate:Record<Level,number>={easy:0.65,normal:0.9,hard:1}
const catchRate:Record<Level,number>={easy:0.4,normal:0.75,hard:1}

function bestColor(hand:readonly number[],excludeId:number):Color{
  const tally:Record<Color,{count:number;points:number}>={
    red:{count:0,points:0},yellow:{count:0,points:0},green:{count:0,points:0},blue:{count:0,points:0}
  }
  for(const id of hand){
    if(id===excludeId)continue
    const c=cardOf(id).color
    if(c){tally[c].count++;tally[c].points+=cardPoints(id)}
  }
  let chosen:Color='red'
  for(const c of colors){
    if(tally[c].count>tally[chosen].count||(tally[c].count===tally[chosen].count&&tally[c].points>tally[chosen].points)){
      chosen=c
    }
  }
  return chosen
}
function threatAhead(v:UnoView):boolean{
  const step=v.direction
  for(let i=1;i<v.count;i++){
    const seat=(v.seat+step*i+v.count)%v.count
    if(v.resigned.includes(seat))continue
    return v.counts[seat]<=2
  }
  return false
}
function scorePlay(v:UnoView,id:number,level:Level):number{
  const {kind}=cardOf(id)
  if(level==='normal'){
    const pts=cardPoints(id)
    return (isWild(id)?-5:10)+pts/5+(kind==='draw2'||kind==='skip'||kind==='reverse'?8:0)
  }
  const urgent=threatAhead(v)
  if(kind==='wild4')return urgent?45:v.hand.length<=2?35:-12
  if(kind==='wild')return v.hand.length<=2?30:-8
  const pts=cardPoints(id)
  let s=12+pts*0.6
  if(kind==='draw2')s+=urgent?34:16
  if(kind==='skip'||kind==='reverse')s+=urgent?24:12
  if(cardOf(id).color===v.activeColor)s+=4
  return s
}

export function decide(v:UnoView,level:Level,random:()=>number=Math.random):Move{
  if(v.unoExposed!==null&&v.unoExposed!==v.seat&&!v.resigned.includes(v.unoExposed)&&v.pendingDraw===null){
    if(random()<catchRate[level])return {key:'catch'}
  }
  const options=playableCards(v)
  if(options.length===0){
    return v.pendingDraw!==null?{key:'pass'}:{key:'draw'}
  }
  let chosen:number
  if(level==='easy'){
    chosen=options[Math.floor(random()*options.length)]
  }else{
    chosen=options[0]
    let best=scorePlay(v,chosen,level)
    for(let i=1;i<options.length;i++){
      const s=scorePlay(v,options[i],level)
      if(s>best){best=s;chosen=options[i]}
    }
  }
  const color=isWild(chosen)?(level==='easy'?colors[Math.floor(random()*colors.length)]:bestColor(v.hand,chosen)):undefined
  const mustCall=needsUnoCall(v.count,v.resigned,v.seat,v.hand.length,v.pendingDraw,chosen)
  const uno=mustCall?random()<callRate[level]:undefined
  return {key:'play',card:chosen,...(color?{color}:{}),...(uno!==undefined?{uno}:{})}
}
