import {Chess} from 'chess.js'
import {legal,square,stone,type Action,type Position} from '../game.ts'
import {declarePoints,shogiLegal,shogiPromotion} from '../shogi.ts'
import {kind,landed,names,taken,where} from '../cpu/tactics.ts'

function pieceAt(p:Position,i:number){
  return where(p,i)+'の'+names(p)[p.cells[i][1]]
}

// A pinned piece may attack a square geometrically but cannot take there.
// For en passant, the destination is different from the pawn being taken.
function response(p:Position,to:number){
  if(p.shogi)return p.cells.findIndex((c,i)=>c[0]===stone(p.turn)&&shogiLegal(p,i).includes(to))
  const target=square(to)
  const reply=new Chess(p.fen).moves({verbose:true}).find(m=>
    m.to===target||m.isEnPassant()&&m.to[0]===target[0]&&m.from[1]===target[1])
  return reply?p.cells.findIndex((_,i)=>square(i)===reply.from):-1
}

function nextLook(after:Position,move:Action,capture:boolean){
  const i=response(after,move.to)
  if(i<0)return ''
  const word=capture?'取り返せます':'取れます'
  return '相手は'+pieceAt(after,i)+'でこの駒を'+word+'。'
}

// Look from the mover's side only on quiet positions. The preceding
// double step never grants that same side an en passant capture.
function reach(p:Position,after:Position,{from,to}:Action){
  const view={...after,turn:p.turn}
  if(view.fen){
    const fields=view.fen.split(' ')
    fields[1]=p.turn?'b':'w'
    fields[3]='-'
    view.fen=fields.join(' ')
  }
  const targets=legal(view,to)
  const victim=targets.find(i=>view.cells[i])
  if(victim!==undefined)return pieceAt(view,victim)+'を狙う形です。相手が守る手に注目しましょう。'
  if(!view.shogi&&view.cells[to][1]!=='p'){
    const center=targets.find(i=>[27,28,35,36].includes(i))
    if(center!==undefined)return '中央の'+square(center)+'に動ける形です。中央からは左右どちらにも向かえます。'
  }
  if(from!==undefined){
    const team=view.cells[to][0]
    const slider=view.cells.findIndex((c,i)=>i!==to&&c[0]===team&&'brqlBR'.includes(c[1])&&legal(view,i).includes(from))
    if(slider>=0)return '元のマスが空き、'+pieceAt(view,slider)+'の通り道が開きました。'
  }
  const space=targets.find(i=>i!==from)
  return space===undefined?'この駒が次に動ける場所を、周りの駒と一緒に確かめましょう。':
    '今の配置なら、この駒は'+where(view,space)+'にも動けます。相手の返しでどう変わるか見ましょう。'
}

function change(p:Position,a:Action){
  const own=kind(p,a),name=names(p),victim=taken(p,a)
  if(a.drop)return '持ち駒の'+name[own]+'を盤に打ちました。'
  if(!p.shogi&&own==='k'&&Math.abs(a.to-a.from!)===2)
    return 'キャスリングでキングを端に寄せ、ルークも同時に中央へ移しました。'
  let text=''
  if(victim){
    if(p.shogi)text=name[victim]+'を取り、'+name[victim.toLowerCase()]+'が持ち駒になりました。'
    else if(!p.cells[a.to])text='アンパッサンで、横に並んだポーンをすれ違いながら取りました。'
    else text='相手の'+name[victim]+'を取りました。'
  }
  if(a.promotion){
    const result=name[landed(p,a)]
    if(!p.shogi)text+='一番奥に着いたポーンを'+result+'に昇格させました。'
    else if(shogiPromotion(p,a.from!,a.to)==='forced')text+='この先に行き場がないため、必ず成ります。'+result+'になりました。'
    else text+=name[own]+'が成って'+result+'になり、'+(own==='r'?'斜めにも1マス動けます。':own==='b'?'縦横にも1マス動けます。':'金将と同じ動きができます。')
  }
  return text
}

function result(after:Position){
  const {reason}=after.outcome!
  switch(reason){
    case '詰み':case 'チェックメイト':return '王を逃がす手も、攻撃を防ぐ手も残っていません。'
    case 'ステイルメイト':return 'チェックはかかっていませんが、相手に合法手がなく引き分けです。'
    case '戦力不足':return '残った駒ではチェックメイトにできないため、引き分けです。'
    case '連続王手の千日手':return '同じ局面を繰り返し、王手をかけ続けた側の負けです。'
    case '千日手':case '同一局面が3回出現':return '同じ局面が繰り返されたため、引き分けです。'
    case '50手ルール':return '駒を取らずポーンも動かさずに双方が50手ずつ指したため、引き分けです。'
    case '持将棋':return 'このアプリの手数の上限に達したため、引き分けです。'
    default:return '相手に指せる手がなく、ここで対局が終わります。'
  }
}

export function pieces(p:Position,after:Position,move:Action){
  if(move.control==='declare')return {title:'入玉を宣言',detail:'玉とほかの駒10枚以上が相手の陣地に入り、持ち駒も含めて'+declarePoints(p)+'点。31点以上で勝ち、24〜30点で引き分けです。'}
  const piece=names(p)[landed(p,move)],king=p.shogi?'玉':'キング',check=p.shogi?'王手':'チェック'
  const effect=change(p,move),capture=!!taken(p,move)
  if(after.outcome)return {title:after.outcome.reason,detail:effect+result(after)}
  const warning=nextLook(after,move,capture)
  if(after.check!==undefined)return {title:check+'をかけました',detail:effect+where(p,after.check)+'の'+king+'が狙われています。'+(warning||'相手はまず、この攻撃を防ぐ必要があります。')}
  if(p.check!==undefined){
    const how=kind(p,move)==='k'?king+'を安全なマスに移しました。':
      capture?king+'への攻撃を止めました。':king+'と攻めてきた駒の間に入り、攻撃を遮りました。'
    return {title:check+'を防ぎました',detail:effect+how+warning}
  }
  const title=move.promotion?piece+'へ'+(p.shogi?'成りました':'昇格'):
    move.drop?piece+'を打ちました':capture?piece+'で駒を取りました':
    !p.shogi&&kind(p,move)==='k'&&Math.abs(move.to-move.from!)===2?'キャスリング':
    kind(p,move)==='p'?piece+'を進めました':piece+'を動かしました'
  return {title,detail:effect+(warning||reach(p,after,move))}
}
