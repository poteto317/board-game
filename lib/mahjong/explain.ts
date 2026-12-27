import {actionNames,type Option} from './actions.ts'
import {assess,discardPlan,distanceText,specialReason,widthText} from './advice.ts'
import type {Method} from './cpu.ts'
import {wind,type Seat} from './model.ts'
import {name,tiles,type Tile} from './tiles.ts'
import type {View} from './view.ts'

export type Explanation={seat:Seat;title:string;reason:string;tile?:Tile;compare?:Tile;meld?:Tile[]}

// For an opponent the only input from its decision is the action that became
// public and the branch taken. Never reconstruct or describe its private hand.
export function explain(before:View,after:View,seat:Seat,d:{option:Option;method?:Method}):Explanation{
  const own=before.seat===seat
  const {option:o,method}=d
  const who=own?'あなた':wind(seat,before.dealer)+'家のCPU'
  const label=o.type==='discard'?'を切った':o.type==='pass'?'見送り':(o.tile?'で':'')+actionNames[o.type]
  const title=who+'・'+(o.tile?name(o.tile):'')+label
  const base={seat,title,tile:o.tile,meld:o.meld?tiles(o.meld):undefined}
  if(o.type!=='discard'&&o.type!=='riichi'){
    const reason=o.type==='pass'&&own?'見送りを選びました。ロンを見送ると、自分の次のツモまではフリテンです。リーチ中なら局の終わりまで続きます。':specialReason(o)
    return {...base,reason}
  }
  if(!own){
    const reason=method==='random'?'やさしいCPUが切れる牌から抽選で選びました。必ずしも手が早く進む一手ではありません。':
      method==='safe'?'リーチしている相手の河に同じ牌があります。その相手からロンされない現物で守りました。':
      method==='forced'?before.hands[seat].riichi?'リーチの後なので、引いた牌をそのまま切りました。':'打牌の選択肢が1種類だけでした。':
      method==='riichi'?'あと1枚で上がれるテンパイです。リーチで役を確保しました。この後は手を自由に変えられません。':
      method==='width'?'テンパイまでの近さを調べ、手が進む牌の残り枚数も見積もって選びました。':
      method==='shape'?'テンパイまでの近さと、ほかの牌と組み合わせやすいかを比べて選びました。':
      '河にこの牌が増えました。相手がすでに切った牌は、その相手にはロンされません。'
    return {...base,reason}
  }
  if(before.own.riichi)return {...base,reason:'リーチ中なので、引いた牌をそのまま切りました。待ちは変わりません。'}
  const rows=assess(before)
  const choice=rows.find(c=>c.option.tile===o.tile)
  if(!choice)return {...base,reason:'手牌から1枚を河に出しました。'}
  const {best,defend}=discardPlan(rows)
  if(defend){
    if(choice.safe)return {...base,reason:'リーチしている相手の現物を切りました。その相手にはロンされないので、手が遠いときの守りに向いています。'}
    const compare=best.option.tile!
    return {...base,compare,reason:'リーチがかかり、こちらは'+distanceText(choice.distance)+'。'+name(compare)+'ならリーチした相手がすでに切った「現物」なので、その相手にロンされずに守れます。'}
  }
  const better=choice.distance>best.distance||choice.distance===best.distance&&choice.count<best.count
  const change=o.type==='riichi'?(after.result?.win?.from===seat?'宣言牌がロンされたため、リーチ棒は出しません。':after.responding?'ロンされなければリーチ成立です。':'リーチをかけました。'):''
  const beside=better?' '+name(best.option.tile!)+'なら'+distanceText(best.distance)+'、手が進む牌は最大'+best.count+'枚です。':''
  return {...base,reason:change+distanceText(choice.distance)+'。'+widthText(choice)+beside,
    compare:better?best.option.tile:undefined}
}
