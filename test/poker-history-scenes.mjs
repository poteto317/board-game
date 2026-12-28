import {pack,shuffled} from '../lib/poker/cards.ts'
import {capture} from '../lib/poker/replay.ts'
import {deal} from '../lib/poker/round.ts'
import {act,cards,passive,seeded} from './poker-helpers.mjs'

// A missed call on the river, breaking a made hand and an automatic
// showdown. Build with the real engine so that every recording is legal.
function fold(){
  const deck=Array(52)
  deck[5]=cards('As')[0]
  deck[11]=cards('Ks')[0]
  deck.splice(12,5,...cards('Qs Js Ts 2c 7d'))
  const rest=pack.filter(c=>!deck.includes(c))
  let r=deal(6,'holdem',{dealer:0,deck:Array.from(deck,x=>x??rest.shift())})
  while(r.stage!=='river')r=passive(r)
  r=act(r,'raise',980)
  while(!r.result)r=act(r,'fold')
  return r
}
function exchange(){
  const hand=cards('As Ks Qs Js Ts'),other=pack.filter(c=>!hand.includes(c))
  const deck=hand.flatMap(c=>[c,other.shift()]).concat(other)
  let r=deal(2,'draw',{dealer:1,deck})
  r=passive(passive(r))
  r=act(r,'draw',hand)
  r=act(r,'draw',[])
  while(!r.result)r=passive(r)
  return r
}
function closeCall(){
  let r=act(deal(2,'holdem',{dealer:1,deck:shuffled(pack,seeded(3))}),'raise',183)
  while(r.stage!=='river')r=passive(r)
  return passive(act(r,'raise',22))
}
function data(r,i){
  const result={id:i.toString(16).padStart(32,'0'),at:1790000000000-i*60000,mode:'cpu',
    level:'normal',count:r.count,variant:r.variant,delta:r.result.delta[0]}
  return capture(r,0,result)
}
export const examples=[fold(),exchange(),deal(2,'holdem',{stack:[1,1999],deck:pack,dealer:0}),
  act(deal(2,'holdem',{dealer:0,deck:pack}),'fold'),fold(),
  act(act(deal(2,'holdem',{dealer:1,deck:pack}),'raise',1000),'fold'),closeCall(),
  act(deal(2,'draw',{dealer:0,deck:pack}),'fold')].map(data)

export const rows=examples.flatMap((t,i)=>{
  const result={key:'banbiyori-poker-v1-result-'+t.result.id,value:JSON.stringify(t.result)}
  const replay={key:'banbiyori-poker-v1-replay-'+t.result.id,
    value:i===4?JSON.stringify({...t,result:{...t.result,level:'hard'}}):JSON.stringify(t)}
  return i===3?[result]:[result,replay]
})
