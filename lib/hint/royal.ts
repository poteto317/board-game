import {Chess} from 'chess.js'
import {other,play,square,stone,type Position,type Action} from '../game.ts'
import {shogiLegal} from '../shogi.ts'
import {mate} from '../cpu/royal.ts'
import {kind,landed,list,names,risk,taken,where,type Node,type Risk} from '../cpu/tactics.ts'
import {hintName,type Hint} from './types.ts'

type Choice={move:Action;after:Position;answers:Node[];danger:Risk}

// Prefer understandable development when the tactical outcomes are close.
// All opening choices must pass the same legal and tactical tests.
function development(p:Position,a:Action){
  if(a.from===undefined||p.ply>5)return 0
  const from=p.turn?p.cells.length-1-a.from:a.from
  const to=p.turn?p.cells.length-1-a.to:a.to
  if(p.shogi){
    if(from===56&&to===47)return 60
    if(from===61&&to===52)return 24
  }else{
    if(a.from===(p.turn?12:52)&&a.to===(p.turn?28:36))return 50
    if(kind(p,a)==='n'&&from>=56&&(to===42||to===45))return 20
  }
  return 0
}

function compare(p:Position,moves:Node[],limit:number):Choice{
  const finish=moves.find(m=>m.final===mate)
  if(finish)return {move:finish.action,after:play(p,finish.action),answers:[],danger:{amount:0}}
  const options=moves.map(m=>({m,ceiling:m.final??(m.value+development(p,m.action)+(m.check?11:0))}))
    .sort((a,b)=>b.ceiling-a.ceiling)
  let result:Choice|undefined,high=-Infinity,visited=0
  for(const {m,ceiling} of options){
    // Opponent's tactics only reduce this bound. This avoids enumerating
    // hundreds of quiet shogi drops after finding a sound alternative.
    if(ceiling<=high)break
    if(visited>=limit){
      // Quiet drops can fill the entire shortlist. If the current choice
      // leaves a piece hanging, still examine up to five direct escapes
      // or captures of its attacker, as in the postgame review.
      const attack:Action|undefined=result?.danger.reply
      if(!p.shogi||!attack||visited>=limit+5)break
      if(m.action.from!==attack.to&&m.action.to!==attack.from)continue
    }
    visited++
    const after=m.shogi??play(p,m.action)
    const answers=after.outcome?[]:list(after)
    const danger=risk(after,answers)
    const score=after.outcome?after.outcome.winner===null?0:after.outcome.winner===p.turn?mate:-mate:
      danger.amount===mate?-mate+1:ceiling-danger.amount
    if(score>high){
      high=score
      result={move:m.action,after,answers,danger}
    }
  }
  if(!result)throw Error('No legal continuation')
  return result
}

// Explain a retreat only when the origin is under attack and the
// recommended destination cannot be captured immediately.
function escaping(p:Position,pick:Choice){
  const {move,answers}=pick
  const {from,to}=move
  if(from===undefined||kind(p,move)==='k'||answers.some(m=>m.action.to===to||
    (p.fen&&kind(p,move)==='p'&&Math.abs(from-to)===16&&m.action.to===(from+to)/2&&taken(pick.after,m.action))))return
  if(p.fen){
    const attacks=new Chess(p.fen).attackers(square(from),p.turn?'w':'b')
    return p.cells.findIndex((_,i)=>attacks.includes(square(i)))
  }
  const enemy={...p,turn:other(p.turn)}
  return p.cells.findIndex((v,i)=>v[0]===stone(enemy.turn)&&shogiLegal(enemy,i).includes(from))
}
function reason(p:Position,pick:Choice,reply?:Action):Pick<Hint,'goal'|'reason'>{
  const {move,after,danger,answers}=pick
  const shogi=!!p.shogi,king=shogi?'玉':'キング',check=shogi?'王手':'チェック'
  const name=names(p),at=move.to<0?'':where(p,move.to)
  const victim=taken(p,move)
  if(move.control==='declare')return {goal:'入玉を宣言する',reason:'入玉の条件を満たしています。今宣言すると'+(after.outcome?.winner===p.turn?'勝ち':'引き分け')+'になります。'}
  const piece=kind(p,move),promoted=landed(p,move)
  const ep=!!victim&&!shogi&&!p.cells[move.to]
  const target=ep?square(move.to+(p.turn?-8:8)):at
  const capture=victim?target+'の'+name[victim]+'を取って':''
  const place=move.drop?at+'に'+name[move.drop]+'を打つ':name[piece]+'を'+at+'へ動かす'
  const opponent=after.check!==undefined
  if(after.outcome){
    if(after.outcome.winner===null)return {goal:'引き分けの手順',reason:place+'と、'+after.outcome.reason+'で引き分けになります。'}
    if(after.outcome.winner===p.turn&&opponent)return {goal:shogi?'1手で詰み':'チェックメイト',
      reason:place+'と'+check+'です。相手には'+king+'を守る合法手がなく、この手で勝てます。'}
    return {goal:'終局する一手',reason:place+'と'+after.outcome.reason+'で'+(after.outcome.winner===p.turn?'勝ち':'負け')+'になります。'}
  }
  if(danger.amount===mate&&reply)return {goal:'相手の決め手に注意',
    reason:place+'手を含め、調べた候補では負けを防げませんでした。相手の「'+hintName(after,reply)+'」が決め手です。'}
  const trade=reply&&reply.to===move.to&&reply.from!==undefined?
    '相手は'+where(after,reply.from)+'の'+name[kind(after,reply)]+'で'+name[promoted]+'を'+(victim?'取り返せます。':'取れます。'):''
  const pressure=opponent?'同時に'+check+'をかけます。':''
  if(p.check!==undefined){
    const how=piece==='k'?king+'を'+at+'へ逃がす':victim?(ep?'アンパッサンで':'')+target+'の'+name[victim]+'を取る':at+'に'+name[piece]+'を入れて攻撃を遮る'
    return {goal:check+'を解く',reason:how+'と、'+check+'を防げます。'+(opponent?'同時に相手へ'+check+'をかけ返せます。':'')}
  }
  if(ep)return {goal:'今だけ使える手',
    reason:'アンパッサンで'+at+'へ斜めに進むと、直前に2マス進んだ'+target+'のポーンを取れます。'+(trade||pressure)}
  if(move.promotion){
    const how=at+'で'+name[promoted]+'に'+(shogi?'成れます。':'昇格できます。')
    if(victim&&trade&&shogi&&piece===victim)return {goal:name[piece]+'を交換する',
      reason:at+'の'+name[victim]+'を取って'+name[promoted]+'に成ります。'+trade+'交換後は双方が'+name[victim]+'を持ち駒にできます。'}
    return {goal:shogi?'成って働きを強める':'ポーンを昇格させる',
      reason:(capture?capture+'、':'')+how+(trade||pressure||(shogi&&'plns'.includes(piece)?'金将と同じ動きになります。':'動ける方向が増えます。'))}
  }
  const threat=escaping(p,pick)
  if(threat!==undefined&&threat>=0){
    const attacker=where(p,threat)+'の'+name[p.cells[threat][1]]
    const how=threat===move.to?name[piece]+'を狙っている'+attacker+'を取り、攻撃を防ぎます。':
      attacker+'に狙われた'+name[piece]+'を'+at+'へ逃がせます。'+(victim?'移動先の'+name[victim]+'も取れます。':'')
    return {goal:name[piece]+'を守る',reason:how+pressure}
  }
  if(victim){
    const hand=shogi?'、'+name[victim.toLowerCase()]+'を持ち駒にできます。':'、相手の戦力を減らします。'
    if(trade)return {goal:'取り合いを読む',reason:shogi?capture+hand+trade:target+'の'+name[victim]+'を取れますが、'+trade}
    return {goal:name[victim]+'を取る',reason:capture+hand+
      (pressure||(!answers.some(m=>m.action.to===move.to)?at+'の'+name[promoted]+'はすぐには取り返されません。':''))}
  }
  if(!shogi&&piece==='k'&&Math.abs(move.from!-move.to)===2)return {goal:'キングを安全な位置へ',
    reason:'キャスリングでキングを'+at+'へ移し、同時にルークを中央に近づけられます。'}
  if(opponent)return {goal:check+'で迫る',reason:place+'と、相手は'+king+'を守る必要があります。受けられる手は'+answers.length+'通りです。'}
  if(!shogi&&piece==='p'&&move.from===(p.turn?12:52)&&move.to===(p.turn?28:36)&&
      p.cells[p.turn?5:61]?.[1]==='b'&&p.cells[p.turn?3:59]?.[1]==='q'){
    return {goal:'中央に出て道を開ける',reason:at+'にポーンを進めると、中央を押さえながらビショップとクイーンの通り道を開けます。'}
  }
  if(shogi&&move.from===(p.turn?24:56)&&move.to===(p.turn?33:47)&&p.cells[p.turn?16:64]===stone(p.turn)+'b'){
    return {goal:'角の通り道を開ける',reason:at+'へ歩を進めると、'+where(p,p.turn?16:64)+'の角が斜めに動けるようになり、中央を狙えます。'}
  }

  const own=after.cells[move.to][0]
  let targets:number[]
  if(shogi)targets=shogiLegal({...after,turn:p.turn},move.to)
  else{
    const game=new Chess(after.fen!)
    targets=after.cells.map((_,i)=>i).filter(i=>game.attackers(square(i),p.turn?'b':'w').includes(square(move.to)))
  }
  const attacked=targets.filter(i=>after.cells[i]&&after.cells[i][0]!==own)
  if(attacked.length){
    const victims=attacked.slice(0,2).map(i=>where(p,i)+'の'+name[after.cells[i][1]])
    return {goal:victims.length>1?'二つの駒を狙う':name[piece]+'で攻める',
      reason:place+'と、'+victims.join('と')+'を'+(victims.length>1?'同時に':'')+'狙えます。'}
  }
  const centre=targets.filter(i=>(shogi?[30,31,32,39,40,41,48,49,50]:[27,28,35,36]).includes(i)).map(i=>where(p,i))
  if(centre.length)return {goal:'中央を押さえる',reason:place+'と、中央の'+centre.join('と')+'に利きます。相手の進出に備える手です。'}
  if(!shogi){
    const friendly=targets.find(i=>after.cells[i][0]===own&&after.cells[i][1]!=='k')
    if(friendly!==undefined)return {goal:'味方に守りをつける',reason:at+'の'+name[piece]+'から'+where(p,friendly)+'の'+name[after.cells[friendly][1]]+'に利きが届きます。'}
  }
  if(piece==='k')return {goal:king+'の位置を整える',reason:at+'は今、相手の利きが届かないマスです。次の攻めに備えます。'}
  if(shogi&&piece==='p')return {goal:'歩を伸ばす',reason:at+'に歩を進めて、前方の'+where(p,move.to+(p.turn?9:-9))+'を押さえます。'}
  return {goal:move.drop?'持ち駒を活用する':'駒の働きを広げる',
    reason:place+'と、'+(targets.length?targets.slice(0,2).map(i=>where(p,i)).join('や')+'に利く形になります。':'次の駒組みの足場になります。')}
}

export function royalHint(pos:Position):Hint{
  const root=list(pos)
  const choice=compare(pos,root,pos.shogi?32:root.length)
  const {move,answers,after,danger}=choice
  const reply=danger.reply??(answers.length?compare(after,answers,7).move:undefined)
  return {move,...reason(pos,choice,reply),reply}
}
