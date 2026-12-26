import {Illegal,play,stone,type Position,type Action} from '../game.ts'
import {placeGo} from '../go.ts'
import {pointName} from '../notation.ts'
import {chains,grid} from '../cpu/go.ts'
import type {Insight} from './types.ts'

const boards=new Map<number,ReturnType<typeof grid>>()
const pass:Action={to:-1,control:'pass'}
const only=(s:Set<number>)=>s.values().next().value!

// Verify the threat by actually taking the stones. A single liberty
// alone is not enough, as the ko rule can forbid the recapture.
function take(pos:Position,to:number){
  try{return placeGo(pos,to)}catch(error){
    if(error instanceof Illegal)return
    throw error
  }
}

export function reviewGo(before:Position,after:Position):Insight{
  const n=before.go!.n,side=before.turn,team=stone(side)
  let gridPoints=boards.get(n)
  if(!gridPoints){gridPoints=grid(n);boards.set(n,gridPoints)}
  const points=gridPoints
  const name=(i:number)=>i===-1?'パス':pointName(i,n)
  const at=after.last!.to
  if(at===-1&&before.go!.passes)return {grade:'normal',title:'連続パスで地を確認',
    reason:'お互いにパスしたので、地の確認に移りました。',tip:'死に石や中立点の指定は分析の手数に含めていません。'}
  const start=chains(before.cells,points)
  const groups=[...new Set(start)].filter(c=>c!==undefined)
  const urgent=groups.filter(g=>g.liberties.size===1)
  const options=new Set(urgent.map(g=>only(g.liberties)))
  const opening=before.ply<Math.min(16,n+2)
  function assess(pos:Position){
    const to=pos.last!.to
    const map=chains(pos.cells,points)
    const liberty=map[to]?.liberties.size??0
    const captured=pos.go!.captures[side]-before.go!.captures[side]
    let saved=0,threatened=0
    for(const g of urgent)if(g.color===team){
      const free=map[g.points[0]]!.liberties.size
      if(free>1)saved+=g.points.length
    }
    let lost=0,danger=-1
    const seen=new Set<number>()
    for(let i=0;i<map.length;i++){
      const group=map[i]
      if(!group||group.liberties.size!==1||group.points[0]!==i)continue
      const onlyPoint=only(group.liberties)
      if(group.color!==team){
        if(to!==-1&&points[to].near.some(q=>map[q]===group))threatened+=group.points.length
        continue
      }
      if(seen.has(onlyPoint))continue
      seen.add(onlyPoint)
      const taken=take(pos,onlyPoint)
      if(!taken)continue
      const count=taken.go!.captures[pos.turn]-pos.go!.captures[pos.turn]
      if(count>lost){lost=count;danger=onlyPoint}
    }
    const preference=to===-1?0:Math.min(liberty,4)+(opening?points[to].star*.13:0)
    const value=captured*10-lost*10+Math.min(saved,5)*2+Math.min(threatened,3)+preference
    return {to,liberty,captured,saved,lost,danger,threatened,value}
  }
  const actual=assess(after)
  const here=name(at)
  const eye=at>=0&&points[at].near.every(i=>before.cells[i]===team)&&
    points[at].diagonal.filter(i=>before.cells[i]&&before.cells[i]!==team).length<=(points[at].near.length===4?1:0)
  const exposed=actual.danger>=0&&actual.lost>actual.captured
  const edge=at>=0&&opening&&points[at].edge===0&&!actual.captured&&!actual.saved&&!actual.threatened&&
    !points[at].near.some(i=>before.cells[i])
  if(exposed||edge||eye||!before.ply){
    if(exposed)options.add(actual.danger)
    for(const [i,p] of points.entries())if(p.star>=24&&!before.cells[i])options.add(i)
    if(exposed&&at>=0)for(const i of points[at].near)if(!before.cells[i])options.add(i)
  }
  let best=actual
  for(const i of options){
    if(i===at)continue
    const p=take(before,i)
    if(!p)continue
    const trial=assess(p)
    if(trial.value>best.value)best=trial
  }
  if((exposed||eye)&&before.go!.passes===0){
    const skip=assess(play(before,pass))
    if(skip.value>best.value)best=skip
  }
  const there=name(best.to)
  const better=best.to===-1?pass:{to:best.to}
  const verb=best.to===-1?'パスすれば':there+'に打てば'
  const reason=at===-1?'パスしました。':actual.captured?here+'で相手の石を'+actual.captured+'個取りました。':
    here+'の石につながる呼吸点（隣の空き）は'+actual.liberty+'か所です。'
  const save=best.saved>actual.saved&&best.lost<actual.lost
  const capture=best.captured>actual.captured&&best.captured-best.lost>actual.captured-actual.lost
  if(exposed&&best.lost<actual.lost&&best.captured-best.lost>actual.captured-actual.lost){
    const self=at>=0&&actual.liberty===1&&actual.danger===only(chains(after.cells,points)[at]!.liberties)
    return {grade:actual.lost-actual.captured>=2?'blunder':'mistake',
      title:self?'自分の石がアタリに':'アタリの石を守る',
      reason:(self?'呼吸点が一つだけです。':'')+'相手に'+name(actual.danger)+'と打たれると、'+actual.lost+'個の石を取られます。',
      tip:save?verb+'アタリの石を'+best.saved+'個助けられます。'+(best.to>=0?'打った石の呼吸点は'+best.liberty+'か所です。':''):
        capture?verb+'相手の石を'+best.captured+'個取って、損を減らせます。':
        verb+(best.lost?'次に取られる石は最大'+best.lost+'個です。':best.liberty>1?'呼吸点が'+best.liberty+'か所あり、すぐには取られません。':'次の1手では自分の石を取られません。'),
      better,reply:{to:actual.danger}}
  }
  if(capture&&best.captured>best.lost){
    return {grade:best.captured-actual.captured>=3?'blunder':'mistake',title:'石を取るチャンス',
      reason,tip:there+'は相手の石の最後の呼吸点です。ここをふさぐと'+best.captured+'個取れます。',better}
  }
  if(actual.captured)return {grade:actual.captured>actual.lost?'good':'normal',title:'相手の石を取った',
    reason,tip:actual.lost?'相手は'+name(actual.danger)+'で'+actual.lost+'個取り返せます。取り合いの後の形も確認しましょう。':'相手の石の最後の呼吸点をふさぎました。次の1手で取られる石はありません。',
    reply:actual.lost?{to:actual.danger}:undefined}
  if(actual.saved)return {grade:'good',title:'アタリを解消',reason:actual.saved+'個の石を助けました。',tip:'呼吸点が一つの石は、先に逃げ道を増やすと取られにくくなります。'}
  if(eye&&best.to!==at)return {grade:'mistake',title:'自分の眼を埋める前に',
    reason:here+'は上下左右を自分の石か盤端が囲む、眼の候補です。',
    tip:best.to===-1?'ほかに必要な手がなければ、パスで空点を残せます。':there+'など別の場所に打って、囲んだ空点を残す案があります。',better}
  if(at===-1)return {grade:'normal',title:'パスで手番を渡した',reason:'次に相手もパスすると、地の確認に移ります。',tip:'地が決まっているか、取られそうな石が残っていないか確認しましょう。'}
  if(edge&&best.to!==at&&best.liberty>actual.liberty)return {
    grade:'mistake',title:'序盤の広がり',reason,
    tip:there+'なら呼吸点が'+best.liberty+'か所あります。隅から数えて3、4線を使うと両側へ伸びやすくなります。',better}
  if(actual.threatened)return {grade:'normal',title:'アタリをかけた',reason:'相手の石'+actual.threatened+'個の呼吸点を一つに減らしました。',tip:'相手が逃げた後も、自分の石がつながっているか確かめましょう。'}
  return {grade:'normal',title:'石の呼吸点',reason,
    tip:actual.liberty<3?'呼吸点が少ない形です。近くの味方につなげる道を探しましょう。':'相手に囲まれる前に、近くの石をつなぐ場所と広い空きを比べましょう。'}
}
