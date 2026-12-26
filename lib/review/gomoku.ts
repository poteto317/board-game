import {type Position} from '../game.ts'
import {rate,win,forced} from '../cpu/gomoku.ts'
import {moveText} from '../notation.ts'
import type {Insight} from './types.ts'

const fork=(score:number)=>score>=forced&&score<win

export function reviewFive(before:Position,after:Position):Insight{
  const board=Int8Array.from(before.cells,v=>v==='b'?1:v==='w'?-1:0)
  const side=before.turn===0?1:-1
  const at=after.last!.to
  const label=(to:number)=>moveText(before,{to})
  const places=(ids:number[])=>ids.slice(0,2).map(label).join('と')
  function find(s:number,test:(score:number)=>boolean){
    const out:number[]=[]
    for(let i=0;i<225;i++)if(!board[i]&&test(rate(board,i,s)))out.push(i)
    return out
  }
  function threats(to:number,s:number){
    board[to]=s
    const wins=find(s,v=>v===win)
    board[to]=0
    return wins
  }

  if(after.outcome?.winner===before.turn)return {grade:'good',title:'五目を完成',reason:label(at)+'で石が'+after.line!.length+'個つながりました。',tip:'相手を止める必要があっても、自分が先に五目を作れる手が最優先です。'}
  const moves=[]
  for(let to=0;to<225;to++)if(!board[to]){
    const a=rate(board,to,side),d=rate(board,to,-side)
    moves.push({to,a,d,score:a+.85*d-Math.abs(to%15-7)-Math.abs(Math.floor(to/15)-7)})
  }
  moves.sort((a,b)=>b.score-a.score)
  const actual=moves.find(m=>m.to===at)!
  const end=moves.find(m=>m.a===win)
  if(end)return {grade:'blunder',topic:'five',title:'その場で勝てた一手',
    reason:label(at)+'では五目が完成せず、相手に手番が渡ります。',
    tip:label(end.to)+'に打てば、この手で5個以上がつながって勝ちです。',better:{to:end.to}}
  const danger=moves.filter(m=>m.d===win).map(m=>m.to)
  if(danger.length>1)return {grade:'normal',title:'すでに2か所の勝ち筋',
    reason:'着手前から相手は'+places(danger)+'のどちらでも五目を作れます。',
    tip:'この手では両方を止められません。相手が四を作る前の局面を見直しましょう。',reply:{to:danger.find(i=>i!==at)!}}
  if(danger.length===1&&danger[0]!==at){
    const to=danger[0]
    return {grade:'blunder',topic:'block',title:'五目を止める一手',reason:label(at)+'に打つと、相手が次に'+label(to)+'で五目を完成できます。',
      tip:label(to)+'を先にふさぎましょう。この局面で相手がすぐに勝てる場所はここだけです。',better:{to},reply:{to}}
  }
  if(fork(actual.a))return {grade:'good',title:'同時に二つの狙い',
    reason:label(at)+'から、次に'+places(threats(at,side))+'で五目ができます。',tip:'相手は1手で両方をふさげません。この形を目指しましょう。'}
  if(danger.length)return {grade:'good',title:'相手の四を止めた',
    reason:label(at)+'は相手があと1手で五目にできる場所でした。',tip:'四は途中に空きがある形も含めて、先にふさぐのが大切です。'}
  const double=moves.find(m=>fork(m.a))
  if(double&&actual.a<4800){
    const to=double.to
    return {grade:'blunder',topic:'fork',title:'二つの勝ち筋を作れる',reason:label(at)+'では相手が自由に打てます。',
      tip:label(to)+'なら次に'+places(threats(to,side))+'で五目を作れます。片方を止められても、もう片方で勝てます。',better:{to}}
  }
  if(actual.a<4800){
    const forks=moves.filter(m=>fork(m.d))
    if(forks.length){
      board[at]=side
      const threat=forks.find(m=>!board[m.to]&&fork(rate(board,m.to,-side)))
      const ends=threat?threats(threat.to,-side):[]
      board[at]=0
      if(threat){
        // The ends of an open four can also neutralize the threat.
        // Confirm the defence removes *all* immediate forks.
        const defence=[...new Set([threat.to,...ends,...forks.map(m=>m.to)])].find(to=>{
          board[to]=side
          const safe=!forks.some(f=>!board[f.to]&&fork(rate(board,f.to,-side)))
          board[to]=0
          return safe
        })
        if(defence!==undefined)return {grade:'blunder',topic:'stopFork',title:'二つの脅威を防ぐ',
          reason:'相手に'+label(threat.to)+'と打たれると、'+places(ends)+'の両方を止められません。',
          tip:label(defence)+'を押さえれば、相手が次に二つの勝ち筋を同時に作るのを防げます。',
          better:{to:defence},reply:{to:threat.to}}
      }
    }
  }
  const best=moves[0]
  const four=threats(at,side)
  if(four.length)return {grade:'good',title:'四で相手に迫る',
    reason:label(four[0])+'に打てば五目になる形です。',tip:'相手がここをふさいだ後も、別の列へ攻めをつなげられるか考えましょう。',reply:{to:four[0]}}
  const attack=moves.find(m=>m.a>=17000&&m.to!==at)
  if(attack&&actual.a<1000&&actual.d<4800){
    const to=attack.to,targets=threats(to,side)
    if(targets.length)return {grade:'mistake',topic:'attack',title:'四を作って先手を取る',
      reason:label(at)+'では、すぐに五目を狙う形になりません。',
      tip:label(to)+'で四を作ると、相手は次に'+label(targets[0])+'をふさぐ必要があります。',better:{to}}
  }
  if(moves.length===1)return {grade:'normal',title:'最後の空き',reason:'打てる交点はここだけです。',tip:'盤全体のつながりを振り返りましょう。'}
  if(!before.ply)return {grade:'normal',title:'最初の石',reason:'最初は石を伸ばせる方向の多さが大切です。',tip:'中央なら縦・横・斜めのどちら側にも十分な空きがあります。',better:at===112?undefined:{to:112}}
  const good=best.score===actual.score
  return {grade:good?'good':'normal',title:'石のつながり',
    reason:actual.d>=4800?'相手が四を作れる場所を一つふさぎました。':'自分も相手も、次の1手では五目になりません。',
    tip:good?'攻めと守りを合わせて評価した有力な手です。':'別案の'+label(best.to)+'でも、縦・横・斜めに石を伸ばせるか比べてみましょう。',
    better:good?undefined:{to:best.to}}
}
