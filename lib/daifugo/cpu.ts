import type {Level} from '../cpu/level.ts'
import {rank} from './cards.ts'
import {preview} from './effects.ts'
import {forecast} from './handoff.ts'
import {legal} from './legal.ts'
import {cardPower,power,requireMove,strength,type Move,type Play,type Question} from './model.ts'
import {active} from './ranks.ts'
import {cutName,ruleName} from './rules.ts'
import type {View} from './view.ts'

export type Advice={move:Move;reason:string}
const skip=(reason:string):Advice=>({move:{key:'skip'},reason})
function response(v:View,q:Question,hard:boolean):Advice{
  const key=q.kind
  const byPower=(a:number,b:number)=>cardPower(v,a)-cardPower(v,b)
  const weak=v.hand.slice().sort(byPower)
  const pool=q.pool?.slice()??[]
  const rival=q.targets?.slice().sort((a,b)=>v.counts[a]-v.counts[b])[0]
  switch(key){
    case 'counter':{
      if(q.foul)return skip(ruleName(q.foul)+'で反則になるため、8切りを見送ります。')
      const fours=weak.filter(c=>rank(c)===4)
      if(q.count&&fours.length>=q.count)return {move:{key:'fourStop',cards:fours.slice(0,q.count)},reason:'8切りを止めて、自分から出せる場を作ります。'}
      if(q.diamond&&weak.includes(18))return {move:{key:'sevenCounter',cards:[18]},reason:'8切りを止めて相手の連続の手番を防ぎます。'}
      return skip('今回は8切りを見送ります。')
    }
    case 'exchange':case 'give':case 'trash':case 'sevenTrash':
      return {move:{key,cards:weak.slice(0,q.count)},reason:'弱い札から手放して、強い札を後に残します。'}
    case 'bomb':{
      const score=(n:number)=>{
        const hit=weak.filter(c=>rank(c)===n).length
        return hit*20+strength(v,n)
      }
      const ranked=pool.sort((a,b)=>score(b)-score(a))
      const cards=ranked.slice(0,q.count)
      if(q.foul&&weak.every(c=>cards.includes(rank(c)))){
        // Replace the least useful hit, keeping at least one rank in hand.
        const i=cards.findLastIndex(n=>weak.some(c=>rank(c)===n))
        if(i>=0&&ranked.length>q.count)cards[i]=ranked[q.count]
      }
      return {move:{key,cards},reason:'手札を減らしながら、場に出ると強い数字も狙います。'}
    }
    case 'point':{
      const canPlay=legal(v,v.hand).length>0
      const target=canPlay?v.seat:q.targets!.slice().sort((a,b)=>v.counts[b]-v.counts[a])[0]
      return {move:{key,target},reason:canPlay?'自分の番を続けてもう一度出せます。':'手札の多い席に手番を回します。'}
    }
    case 'doom':return {move:{key,target:rival},reason:'手札が少なく、上がりの近い相手を選びます。'}
    case 'zombie':case 'black7':
      return {move:{key,cards:[pool.sort(byPower)[0]],target:rival},reason:'手札の少ない相手に、出しにくい札を渡します。'}
    case 'galaxy':{
      const best=pool.sort(byPower).reverse().slice(0,2)
      if(byPower(best[0],weak[0])>0&&byPower(best[1],weak[1])>=0)
        return {move:{key,cards:[...best,...weak.slice(0,2)]},reason:'弱い2枚と交換して、強い札をそろえます。'}
      return skip('今の手札を残したほうが有利です。')
    }
    default:{
      const c=pool.sort(byPower).at(-1)!
      if(hard&&weak.length>2&&cardPower(v,c)>=12)
        return {move:{key,cards:[c]},reason:'強い札を拾い、場を取り戻す機会を作ります。'}
      return skip('手札を増やさず、先に上がることを目指します。')
    }
  }
}

function rate(v:View,x:Play,level:Level,urgent:boolean,fx:ReturnType<typeof preview>,decline=false){
  const hard=level==='hard'
  const length=x.cards.length
  const value=power(v,x)
  const move:Move={key:x.key,...decline?{decline}:{}}
  const {left,removed,foul}=forecast(v,x,fx)
  const out=fx.instant||left===0&&!foul
  if(out)return {move,score:500,reason:decline?'革命を見送れば、反則にならずに上がれます。':'この手で上がれます。'}
  if(!left)return {move,score:-500,reason:'反則になる最後の札です。ほかに出せる手がありません。'}
  if(level==='easy')return {move,score:-value+length*0.1,reason:'出せる中で弱い数字から使います。'}
  let score=length*10-value*.55
  let reason=length>1?'一度に'+length+'枚出して、手札を減らします。':'強い札を残し、出せる中で弱い札から使います。'
  if(fx.cut){score+=11;reason=cutName(fx.cut)+'で場を流し、次も先に出せます。'}
  if(fx.releases.length){
    score+=foul?-150:removed*8
    reason=foul?ruleName(foul)+'に注意します。':'追加で'+removed+'枚、手札を減らせます。'
  }
  if(fx.effects.includes('thief')&&left>v.hand.length-length)reason='次の人から強い札をもらい、手札を入れ替えます。'
  if(hard){
    const rest=v.hand.filter(c=>!x.cards.includes(c))
    if(rest.length===1){
      const last=legal({...v,lock:{},pile:undefined,must:undefined},rest)[0]
      if(last&&preview(v,last).foul){
        score-=35
      }else if(v.hand.length===2&&legal({...v,lock:{},pile:undefined,must:undefined},x.cards).some(t=>preview(v,t).foul)){
        reason='最後に残すと反則になる札を、今のうちに出します。'
      }
    }
    if(length===1&&rest.some(c=>rank(c)===x.ranks[0]))score-=6
    if(x.cards.some(c=>c>=52)&&left>2)score-=6
    if(urgent&&v.pile&&length===1&&!fx.cut){
      score+=value
      reason='残り少ない相手がいるので、強い札で上がりを防ぎます。'
    }
  }
  return {move,score,reason}
}

export function decide(v:View,level:Level):Advice{
  requireMove(!v.order&&v.turn===v.seat&&active(v,v.seat))
  if(v.ask)return response(v,v.ask,level==='hard')
  const urgent=v.counts.some((n,i)=>i!==v.seat&&active(v,i)&&n<=2)
  const keepOrder=level==='hard'&&v.hand.reduce((a,c)=>a+cardPower(v,c),0)>v.hand.length*6
  let best:ReturnType<typeof rate>|undefined
  for(const x of legal(v,v.hand)){
    const fx=preview(v,x)
    let d=rate(v,x,level,urgent,fx)
    if(fx.optional){
      const other=rate(v,x,level,urgent,preview(v,x,true),true)
      if(other.score>d.score||other.score===d.score&&d.score<500&&keepOrder)d=other
    }
    if(!best||d.score>best.score)best=d
  }
  if(!best)return {move:{key:'pass'},reason:'条件に合う札がないので、ここはパスです。'}
  if(v.pile&&best.score<=-100)return {move:{key:'pass'},reason:'上がると反則になるので、場が流れるのを待ちます。'}
  return {move:best.move,reason:best.reason}
}
