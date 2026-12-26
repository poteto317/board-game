import {Illegal,stone,type Action,type Position} from '../game.ts'
import {countGo,placeGo} from '../go.ts'
import {chains,goGrid} from '../cpu/go.ts'
import {coordinate} from '../places.ts'

// Capturing one stone is not sufficient for ko. Check that immediately
// capturing it back would reproduce the entire previous board.
function repeatsBoard(before:Position,after:Position,at:number){
  if(!after.go?.previous)return false
  try{
    const back=placeGo({...after,go:{...after.go,previous:undefined}},at)
    return back.cells.every((c,i)=>c===before.cells[i])
  }catch(e){
    if(e instanceof Illegal)return false
    throw e
  }
}

export function markFeedback(pos:Position,move?:Action){
  if(move?.control!=='mark'||!pos.go?.review)return
  const {dead,neutral}=pos.go.review
  if(pos.cells[move.to])return dead.includes(move.to)?
    '死に石に指定しました。終局時に取り除き、'+(pos.cells[move.to]==='b'?'白':'黒')+'の取った石に加えます。':'死に石の印を外しました。この石を盤に残して数えます。'
  return neutral.includes(move.to)?
    'この場所は中立点です。どちらの地にも数えません。':'中立点の印を外し、囲んだ側の地として数え直しました。'
}

export function territory(p:Position,after:Position,move:Action){
  const {control,to}=move
  if(control==='pass')return after.go?.review?
    {title:'2人続けてパス',detail:'地の確認に移ります。囲った空きと取った石を数えます。まだ打ちたいときは再開できます。'}:
    {title:'石を置かずにパス',detail:'これ以上打たなくてよいときは、相手に番を渡せます。相手もパスすると地を確認します。'}
  if(control==='resume')return {title:'対局を再開',detail:'地の確認で付けた印をすべて外しました。再開を選んだので、次はCPUから打ちます。'}
  if(control==='accept'){
    const [black,white]=countGo(after).totals
    return {title:'地と取った石で勝負',detail:'CPUも同意し、黒'+black+'目、白'+white+'目で終局。白には後手の分として6目半（コミ）を加えています。'}
  }
  const team=stone(p.turn),points=goGrid(p.go!.n)
  const old=chains(p.cells,points),next=chains(after.cells,points)
  const own=next[to]!,liberties=own.liberties.size
  const name=(i:number)=>coordinate(p,i)
  const taken=p.cells.flatMap((v,i)=>v&&!after.cells[i]?[i]:[])
  const opening='呼吸点（上下左右の空き）は'+liberties+'か所です。'
  const only=[...own.liberties][0]
  const warning=liberties===1?'残る呼吸点は'+name(only)+'だけ。次にふさがれると取られます。':''
  if(taken.length){
    const gone=taken.length+'個を取りました。'
    if(taken.length===1&&repeatsBoard(p,after,taken[0]))return {title:'コウで1個取る',
      detail:'相手がすぐ'+name(taken[0])+'で取り返すと同じ盤に戻ります。コウのルールで、先に別の場所に打つ必要があります。'}
    return {title:'最後の呼吸点をふさぐ',detail:name(taken[0])+'の石'+(taken.length>1?'を含む':'')+gone+(warning||opening)}
  }
  const linked=new Set(points[to].near.map(i=>old[i]).filter(g=>g?.color===team))
  const rescued=[...linked].find(g=>g?.liberties.size===1)
  if(warning)return {title:'自分の石がアタリ',detail:'アタリはあと1手で取られる形です。'+warning}
  if(rescued)return {title:'アタリの石を助ける',
    detail:name(rescued.points[0])+'につながる石が逃げました。呼吸点（隣の空き）が1か所から'+liberties+'か所に増えました。'}
  const threat=points[to].near.map(i=>next[i]).find(g=>g&&g.color!==team&&g.liberties.size===1)
  if(threat)return {title:'相手の石にアタリ',
    detail:'相手の石'+threat.points.length+'個に残った呼吸点（隣の空き）は'+name([...threat.liberties][0])+'だけ。ここをふさぐと取れる形です。'}
  if(linked.size>1)return {title:'味方の石をつなぐ',detail:linked.size+'組がひとつになり、周りの空きを共有できます。'+opening}
  if(points[to].star===24)return {title:'隅の星に打つ',detail:'隅は二つの辺を使って地を囲いやすい場所です。'+opening}
  if(linked.size)return {title:'味方の石から伸びる',detail:own.points.length+'個の石がひと続きになりました。'+opening}
  const edge=points[to].edge
  return {title:edge===0?'盤の端に打つ':edge===1?'辺の近くに打つ':'新しい石を置く',
    detail:opening+(edge<2?'盤の外には伸びられないので、周りの空きを大切にしましょう。':
      'ここから'+name(only)+'へ伸ばすと、縦か横につながった一組の石になります。')}
}
