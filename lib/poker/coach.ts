import type {Level} from '../cpu/level.ts'
import {label,suit,type RandomIndex} from '../daifugo/cards.ts'
import {value} from './cards.ts'
import {legal} from './bet.ts'
import {best,handName} from './hand.ts'
import {total,type Move} from './model.ts'
import type {View} from './view.ts'
import {decide} from './cpu.ts'

export function describe(p:View,m:Move){
  if(m.key==='draw')return m.cards.length?m.cards.length+'枚交換':'交換しない'
  const {call,max}=legal(p)
  if(m.key==='fold')return 'フォールド'
  if(m.key==='check')return 'チェック'
  if(m.key==='raise')return (m.to===max?'オールイン':p.price?'レイズ':'ベット')+' 合計'+m.to+'点'
  return (call===p.stack[p.turn]?'オールインで':'')+'コール ＋'+call+'点'
}

function holding(v:View){
  const cards=v.board.concat(v.hand)
  if(cards.length<5)return '手札は'+v.hand.map(label).join('・')+'。'
  return '今は'+handName(best(cards))+'。'
}

function drawAim(keep:number[]){
  if(!keep.length)return '新しい5枚で役を作り直します。'
  const letters=keep.map(label).join('・')+'を残し、'
  const ranks=[...new Set(keep.map(value))]
  if(keep.length===4&&new Set(keep.map(suit)).size===1)return letters+'同じマークのフラッシュを狙います。'
  if(keep.length===4&&ranks.length===4&&
    (Math.max(...ranks)-Math.min(...ranks)<=4||ranks.every(x=>x===14||x<=5)))return letters+'連番のストレートを狙います。'
  if(keep.length===4&&ranks.length===2)return letters+'フルハウスを狙います。'
  if(keep.length===3&&ranks.length===1)return letters+'フォーカードやフルハウスを狙います。'
  if(keep.length===2&&ranks.length===1)return letters+'ツーペアやスリーカードを狙います。'
  return letters+'新しい組み合わせを探します。'
}

// The CPU's public commentary describes the decision from pot size and
// action only. The private part is reserved for the player's own help.
export function explain(v:View,m:Move,own:boolean){
  const {call}=legal(v)
  const prefix=own?holding(v):''
  switch(m.key){
    case 'draw':{
      const n=m.cards.length
      if(!n)return prefix+'交換せず、この5枚の強さで最後のベットに進みます。'
      if(!own)return n===5?'5枚をすべて替えて、役を一から作り直します。':
        (5-n)+'枚を残し、残りの'+n+'枚で役の改善を狙います。'
      const keep=v.hand.filter(c=>!m.cards.includes(c))
      return prefix+m.cards.map(label).join('・')+'を交換。'+drawAim(keep)
    }
    case 'fold':return prefix+'続けるにはさらに'+call+'点が必要です。フォールドでこれ以上の出費を防ぎ、次のハンドに備えます。'
    case 'check':return prefix+'今は追加が0点です。チェックならチップを使わずに相手の出方や次の展開を見られます。'
    case 'call':return prefix+'ポットは'+total(v.paid)+'点。'+call+'点を追加して、'+
      (call===v.stack[v.turn]?'全額を出した分までの取り分を争います。':'自分から額を上げずに勝負を続けます。')
    case 'raise':{
      const locked=v.stack.some((n,i)=>i!==v.turn&&!v.folded[i]&&n===0)
      return prefix+'この段階で合計'+m.to+'点にします。'+(locked?
        'ほかの人の参加に必要な額を増やします。オールインした人とは最後に役を比べます。':
        '相手が乗れば取り分が増え、全員が降りればその場で獲得できます。')
    }
  }
}

// Only a human's own hint may include information about their cards.
export function suggest(v:View,level:Level,rng?:RandomIndex){
  const {move,samples,equity}=decide(v,level,rng)
  const note=samples?' 未知の札を仮に'+samples+'回配った試算です。全員が出せる範囲でコールしたとき、参加できるポットの平均の取り分は約'+Math.round(100*equity)+'%です。':''
  const reason=explain(v,move,true)+note
  return {move,reason}
}
