import {Chess} from 'chess.js'
import {chessMoves,chessWorth,mate,shogiMoves,shogiWorth} from '../cpu/royal.ts'
import {Illegal,play,square,stone,type Action,type Position} from '../game.ts'
import {shogiLegal,shogiNames,shogiSquare} from '../shogi.ts'
import {moveText,pieceNames} from '../notation.ts'
import {same,type Insight} from './types.ts'

type Node=ReturnType<typeof chessMoves>[number]
const list=(p:Position)=>p.shogi?shogiMoves(p):chessMoves(p.fen!,p.repeats)
const names=(p:Position)=>p.shogi?shogiNames:pieceNames
const where=(p:Position,to:number)=>p.shogi?shogiSquare(to):square(to)
const kind=(p:Position,a:Action)=>a.drop??p.cells[a.from!]?.[1]
const landed=(p:Position,a:Action)=>a.promotion?(p.shogi?kind(p,a).toUpperCase():a.promotion):kind(p,a)
function taken(p:Position,a:Action){
  if(a.control)return
  if(p.cells[a.to])return p.cells[a.to][1]
  // A diagonal pawn move onto an empty square is en passant.
  if(p.fen&&kind(p,a)==='p'&&a.to%8!==a.from!%8)return 'p'
}
function cost(p:Position,piece?:string){
  if(!piece)return 0
  // Captured shogi pieces become unpromoted material in the other hand.
  return p.shogi?shogiWorth[piece]+shogiWorth[piece.toLowerCase()]:chessWorth[piece]
}
function gain(p:Position,a:Action){
  if(a.control)return 0
  const values=p.shogi?shogiWorth:chessWorth
  const promotion=a.promotion?values[landed(p,a)]-values[kind(p,a)]:0
  return cost(p,taken(p,a))+promotion
}

// Check legal recaptures rather than counting geometric attacks from
// pinned pieces. An equal trade should not look like a free capture.
function defended(m:Node){
  const {to}=m.action
  if(m.shogi){
    const pos=m.shogi,team=stone(pos.turn)
    return pos.cells.some((c,i)=>c[0]===team&&shogiLegal(pos,i).includes(to))
  }
  const chess=new Chess(m.fen!,{skipValidation:true}),target=square(to)
  return chess.attackers(target,chess.turn()).some(from=>
    chess.moves({square:from,verbose:true}).some(r=>r.to===target))
}
type Risk={amount:number;reply?:Action}
function risk(pos:Position,moves:Node[]):Risk{
  let amount=0,reply:Action|undefined
  for(const m of moves){
    if(m.final===mate)return {amount:mate,reply:m.action}
    if(m.final!==undefined||!m.tactical)continue
    let value=gain(pos,m.action)
    if(value<=amount)continue
    if(defended(m))value-=cost(pos,landed(pos,m.action))
    if(value>amount){amount=value;reply=m.action}
  }
  return {amount,reply}
}

function describe(p:Position,a:Action){
  const name=names(p),capture=taken(p,a),text=moveText(p,a)
  if(a.control)return text+'が可能です。'
  if(capture)return text+'で'+name[capture]+'を取れます。'
  if(a.promotion)return text+'で'+name[landed(p,a)]+'に'+(p.shogi?'成れます。':'昇格できます。')
  if(a.drop)return text+'で持ち駒の'+name[a.drop]+'を使います。'
  return text+'を試しましょう。'
}

function defense(p:Position,after:Position,proposal:Action,reply?:Action){
  const safer=play(p,proposal)
  const name=names(p),removed=taken(p,proposal)
  const king=p.shogi?'玉':'キング'
  if(kind(p,proposal)==='k'&&reply){
    return (removed?name[removed]+'を取りながら、':'')+king+'を'+where(p,proposal.to)+'に逃がせば、次の1手で詰まされません。'
  }
  if(reply&&reply.to>=0){
    const attack=play(after,reply)
    const to=reply.to,k=attack.check
    const n=p.shogi?9:8
    const piece=attack.cells[to]?.[1].toLowerCase()
    if(k!==undefined&&safer.cells[k]===attack.cells[k]&&piece&&'qbrl'.includes(piece)){
      const dx=k%n-to%n,dy=Math.floor(k/n)-Math.floor(to/n)
      const straight=(dx===0||dy===0)&&'qrl'.includes(piece)
      const diagonal=Math.abs(dx)===Math.abs(dy)&&'qb'.includes(piece)
      if(straight||diagonal){
        const step=Math.sign(dx)+n*Math.sign(dy)
        for(let j=to+step;j!==k;j+=step){
          const c=safer.cells[j]
          if(c&&c[0]===safer.cells[k][0]&&!attack.cells[j]){
            return where(p,j)+'の'+name[c[1]]+'が、'+where(p,to)+'から'+king+'への'+(diagonal?'斜めの':'')+'攻撃を遮ります。'
          }
        }
      }
    }
    if(removed&&proposal.to===reply.from)return '先に'+name[removed]+'を取って、相手の決め手を防ぎます。'
    if(safer.check!==undefined)return '先に'+(p.shogi?'王手':'チェック')+'をかければ、相手は守りに応じる必要があります。'
    // If the very same attack is still legal, show one verified way
    // to answer it. Sometimes the key is keeping an escape available.
    let continuation:Position
    try{continuation=play(safer,reply)}catch(e){
      if(e instanceof Illegal)return 'この手なら相手は同じ手順で詰ませることができません。'
      throw e
    }
    if(!continuation.outcome&&continuation.check!==undefined){
      const escape=list(continuation).filter(m=>m.final!==-mate).sort((a,b)=>b.order-a.order)[0]
      if(escape)return '同じ攻めを受けても、'+moveText(continuation,escape.action)+'で'+(p.shogi?'王手':'チェック')+'を防げます。'
    }
  }
  return moveText(p,proposal)+'なら、次の1手での負けを防げます。'
}

function immediate(p:Position,a:Action){
  const position=play(p,a)
  return moveText(p,a)+'で'+position.outcome!.reason+'となり、勝ちです。'
}

// Compute one complete legal reply list on the real line. It is also
// the next position's root. Examine a bounded set of promising captures,
// evasions and defensive alternatives without using the game CPU's timer.
export function royalReviewer(){
  let cached:{pos:Position;root:Node[]}|undefined
  return function reviewRoyal(p:Position,after:Position):Insight{
    const move=after.last!,at=moveText(p,move)
    const shogi=!!p.shogi,check=shogi?'王手':'チェック',name=names(p)
    if(after.outcome?.winner===p.turn)return {grade:'good',title:'勝負を決めた手',
      reason:at+'で'+after.outcome.reason+'です。',tip:'この手で勝ちが確定しました。'}
    const root=cached?.pos===p?cached.root:list(p)
    const won=root.find(m=>m.final===mate)
    if(won)return {grade:'blunder',title:won.action.control?'勝てる宣言を見逃した':'1手で勝てる局面',
      reason:at+'ではその場で勝ちになりません。',tip:immediate(p,won.action),better:won.action}
    if(root.length===1)return {grade:'normal',title:'唯一の合法手',reason:at+'と指しました。',
      tip:check+'を受けたときは、自分の'+(shogi?'玉':'キング')+'を守る手だけが選べます。'}
    if(after.outcome?.winner===null)return {grade:'normal',title:'引き分け',
      reason:at+'で'+after.outcome.reason+'になりました。',tip:'勝ちを目指すなら、同じ結果にならない別の進め方を盤上で試しましょう。'}
    const replies=after.outcome?[]:list(after)
    cached={pos:after,root:replies}
    const loss:Risk=after.outcome?{amount:mate}:risk(after,replies)
    const earned=gain(p,move),net=earned-loss.amount
    const unit=shogi?185:90
    let best=net,proposal:Action|undefined,remaining=0
    const captures=root.filter(m=>!same(m.action,move)&&gain(p,m.action)>0).sort((a,b)=>b.order-a.order)
    const sorted=root.filter(m=>!same(m.action,move)&&!m.action.control&&m.final===undefined)
      .sort((a,b)=>b.order-a.order)
    const reply=loss.reply
    const escape=reply?sorted.filter(m=>m.action.from===reply.to||m.action.to===reply.from):[]
    const candidates=new Set([...captures.slice(0,5),...escape.slice(0,5),...sorted.slice(0,5)])
    for(const m of candidates){
      const extra=gain(p,m.action)
      if(m.final!==undefined||extra<best+unit&&best>-mate/2)continue
      const next=m.shogi??play(p,m.action)
      if(next.outcome)continue
      const answer=risk(next,list(next))
      if(answer.amount===mate)continue
      const value=extra-answer.amount
      if(value>best){best=value;proposal=m.action;remaining=answer.amount}
      if(best>=0&&extra===0)break
    }
    if(loss.amount===mate){
      const detail=reply?'相手の「'+moveText(after,reply)+'」で'+play(after,reply).outcome!.reason+'です。':
        at+'で'+after.outcome!.reason+'により負けました。'
      if(proposal)return {grade:'blunder',title:reply?(shogi?'1手詰めを許した':'次にメイトされる手'):'負けを避ける手',
        reason:detail,tip:defense(p,after,proposal,reply),better:proposal,reply}
      return {grade:'normal',title:'相手に決め手',reason:detail,tip:'調べた候補では防げませんでした。少し前の局面から守り方を見直しましょう。',reply}
    }
    if(proposal&&best-net>=unit){
      const capture=taken(p,proposal)
      const bad=best-net>=(shogi?570:275)
      const victim=reply&&taken(after,reply)
      const severe=!!reply&&net<0
      const title=severe?(victim?name[victim]+'を取られる手':shogi?'成りを許す手':'昇格を許す手'):
        capture?name[capture]+'を取るチャンス':proposal.promotion?(shogi?'成るチャンス':'昇格のチャンス'):'駒の損を減らす'
      const reason=reply?'この後、相手は'+describe(after,reply):at+'では'+(capture?name[capture]+'を取る機会':proposal.promotion?'駒を強化する機会':'駒を得る機会')+'を逃します。'
      const avoids=severe&&!remaining&&!capture&&!proposal.promotion
      const tip=avoids?moveText(p,proposal)+'なら、次の取り合いでの駒損を防げる見込みです。':
        describe(p,proposal)+(remaining?'取り返される分を考えても、実戦より駒の損得が改善します。':'次の取り合いでも駒得が見込めます。')
      return {grade:bad?'blunder':'mistake',title,reason,tip,better:proposal,reply}
    }
    const got=taken(p,move)
    if(net>=unit)return {grade:'good',title:got?'駒を取って得をする':shogi?'成って戦力を強化':'昇格で戦力を強化',
      reason:at+'で'+(got?name[got]+'を取りました。':name[landed(p,move)]+'になりました。'),
      tip:got&&shogi?'取った駒は成る前の姿で持ち駒になります。':'すぐに取り返される分を考えても駒得の見込みです。'}
    if(reply&&net<0)return {grade:'normal',title:'相手の狙い',reason:'相手は'+describe(after,reply),
      tip:'この場面で明確な改善手は見つかりませんでした。少し前から駒を守る方法を考えましょう。',reply}
    if(after.check!==undefined)return {grade:'normal',title:check+'で迫る',reason:at+'で'+check+'をかけました。',
      tip:'相手が応じられる手は'+replies.length+'通りです。逃げ道と取り返す手に注目しましょう。'}
    if(got)return {grade:'normal',title:'駒の交換',reason:at+'で'+name[got]+'を取りました。',
      tip:'取り返された後に、自分が使いやすい駒が残るか確認しましょう。',reply}
    if(move.drop)return {grade:'normal',title:'持ち駒を活用',reason:where(p,move.to)+'に'+name[move.drop]+'を打ちました。',tip:'打った駒を支える味方と、次に狙える相手の駒を確認しましょう。'}
    const castled=p.fen&&kind(p,move)==='k'&&Math.abs(move.from!-move.to)===2
    return {grade:'normal',title:castled?'キャスリング':p.check!==undefined?check+'を解消':'駒の安全を確認',
      reason:at+'の後、すぐに大きく駒を損する応手は見つかりませんでした。',
      tip:castled?'キングを端に寄せ、ルークを中央側へ動かしました。':shogi?'玉の周りの金銀と、飛車や角の通り道を確認しましょう。':'中央のマスを守りつつ、ほかの駒の通り道を作れるか確認しましょう。'}
  }
}
