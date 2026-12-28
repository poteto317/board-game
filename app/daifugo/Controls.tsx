import {useMemo,useState} from 'react'
import {Check,Lightbulb,Undo2} from 'lucide-react'
import {face,label,rank} from '../../lib/daifugo/cards'
import {decide,type Advice} from '../../lib/daifugo/cpu'
import {preview} from '../../lib/daifugo/effects'
import {forecast} from '../../lib/daifugo/handoff'
import {legal} from '../../lib/daifugo/legal'
import {basis,type Move,type Play,type Position,type Question} from '../../lib/daifugo/model'
import {effectNames,ruleName} from '../../lib/daifugo/rules'
import type {View} from '../../lib/daifugo/view'
import {useHintsEnabled} from '../Settings'
import {Card} from './Cards'

const verbs={exchange:'交換する',give:'渡す',trash:'捨てる',sevenTrash:'捨てる',bomb:'指定する',doom:'指名する',
  point:'指名する',counter:'返す',salvage:'拾う',zombie:'渡す',raise:'拾う',satan:'拾う',black7:'渡す',pickup:'拾う',galaxy:'交換する',tax:'受け取る'}
const draws=['salvage','zombie','raise','satan','black7','pickup','galaxy','tax']
function request(q:Question,names:string[]){
  if(q.kind==='counter'){
    const list=[q.count?'4を'+q.count+'枚':'',q.diamond?'♦7':''].filter(Boolean)
    return '8切りに '+list.join(' または ')+' を出せます。'
  }
  if(q.kind==='exchange'||q.kind==='give')return names[q.recipient!]+'に渡す札を'+q.count+'枚選びます。'
  if(q.kind==='bomb')return '全員が捨てる数字を'+q.count+'つ選びます。'
  if(q.kind==='galaxy')return '公開札と手札から2枚ずつ選びます。'
  if(q.kind==='point')return '次に出す人を選びます。'
  if(q.kind==='doom')return '最下位側にする相手を選びます。'
  if(q.targets)return '相手と渡す公開札1枚を選びます。'
  if(draws.includes(q.kind))return '拾う公開札を'+q.count+'枚まで選べます。'
  return '手札から捨てる札を'+q.count+'枚選びます。'
}
function selected(hand:number[],next:number,max:number){
  return hand.includes(next)?hand.filter(c=>c!==next):max===1?[next]:hand.length<max?[...hand,next]:hand
}
function handCount(q?:Question){
  if(!q)return 13
  if(q.kind==='galaxy')return 2
  if(q.kind==='counter')return Math.max(1,q.count)
  return q.pool||q.targets?0:q.count
}
function canAnswer(q:Question,hand:number[],pool:number[],target?:number){
  if(q.targets&&target===undefined)return false
  if(q.kind==='counter')return !!q.diamond&&hand.length===1&&hand[0]===18||
    !!q.count&&hand.length===q.count&&hand.every(c=>rank(c)===4)
  if(q.kind==='galaxy')return pool.length===2&&hand.length===2
  if(q.kind==='raise'||q.kind==='pickup')return pool.length>0&&pool.length<=q.count
  return hand.length+pool.length===q.count
}
export function playName(v:Position,x:Play){
  const kind={group:x.cards.length===1?'1枚':x.cards.length+'枚組',stairs:'階段',emperor:'エンペラー',cross:'サザンクロス',skipRun:'飛び連番'}[x.shape]
  const sub=x.ranks.filter((n,i)=>x.cards[i]>=52&&n!==16)
  const compare=x.shape==='stairs'||x.shape==='skipRun'||x.shape==='emperor'?'（基準 '+face(basis(v,x))+'）':''
  return kind+compare+(sub.length?'（ジョーカー → '+sub.map(face).join('・')+'）':'')
}
type Props={v:View;names:string[];enabled:boolean;solo:boolean;send:(m:Move)=>void;busy:boolean}

export function Controls({v,names,enabled,solo,send,busy}:Props){
  const [chosen,choose]=useState<number[]>([])
  const [pool,pick]=useState<number[]>([])
  const [target,point]=useState<number>()
  const [variant,setVariant]=useState('')
  const [decline,avoid]=useState(false)
  const on=useHintsEnabled()
  const [hint,suggest]=useState<Advice|null>(null)
  const q=v.ask
  const plays=useMemo(()=>enabled&&!q?legal(v,v.hand):[],[enabled,q,v])
  const candidates=plays.filter(x=>chosen.every(c=>x.cards.includes(c)))
  const matches=candidates.filter(x=>x.cards.length===chosen.length)
  const play=matches.find(x=>x.key===variant)??matches[0]
  const fx=play?preview(v,play,decline):undefined
  const max=handCount(q)
  const ready=q?canAnswer(q,chosen,pool,target):!!play
  const action=q?q.kind==='counter'?chosen[0]===18?'sevenCounter':'fourStop':q.kind:play?.key
  const outgoing=chosen.length===v.hand.length
  const bombOut=q?.kind==='bomb'&&v.hand.every(c=>pool.includes(rank(c)))
  const result=fx&&play?forecast(v,play,fx):undefined
  const warning=q?(outgoing||bombOut?q.foul:undefined):result?.foul
  const pass=q?'skip':'pass'
  function clear(){
    choose([]);pick([]);point(undefined);avoid(false);setVariant('');suggest(null)
  }
  // A suggested move is ephemeral. Keep manual choices when settings change.
  if(!on&&hint)clear()
  function selectHand(c:number){
    suggest(null);setVariant('');avoid(false)
    choose(selected(chosen,c,max))
  }
  function usable(c:number){
    if(!enabled||busy||!max)return false
    if(chosen.includes(c))return true
    if(q){
      if(q.kind==='counter')return !chosen.length||rank(c)===4&&chosen[0]!==18&&chosen.length<q.count
      return chosen.length<max||max===1
    }
    return candidates.some(x=>x.cards.includes(c))||matches.length>0&&plays.some(x=>x.cards.includes(c))
  }
  function press(c:number){
    if(q?.kind==='counter'){
      if((!q.count||rank(c)!==4)&&!(q.diamond&&c===18))return
    }
    if(!q&&!candidates.some(x=>x.cards.includes(c))){
      suggest(null);setVariant('');avoid(false);choose([c])
    }else selectHand(c)
  }
  function submit(){
    if(!ready||!action||busy||!enabled)return
    if(!q)send({key:action,...fx?.optional?{decline}:{}})
    else send({key:action,...(chosen.length||pool.length)?{cards:[...pool,...chosen]}:{},...target===undefined?{}:{target}})
  }
  function help(){
    clear()
    const d=decide(v,'hard'),m=d.move
    const option=plays.find(x=>x.key===m.key)
    suggest(d)
    if(option){choose(option.cards);setVariant(m.key);avoid(!!m.decline)}
    else if(q){
      point(m.target)
      const input=m.cards??[]
      if(q.pool){
        pick(input.slice(0,q.count))
        choose(input.slice(q.count))
      }else choose(input)
    }
  }
  const info=q?request(q,names):play&&fx?playName(v,play)+(fx.effects.length?' ・ '+effectNames(fx,result?.left===0):''):
    !plays.length?'出せる札がありません。パスしましょう。':chosen.length?'続けて出す札を選んでください。':
    v.must!==undefined?label(v.must)+' を含めて出します。':v.pile?'場より強い'+playName(v,v.pile)+'を選びます。':'最初に出す札を選びます。'
  return <section className="df-controls">
    <div className="df-control-top">
      <b>{enabled?q?.kind==='counter'?'8切りに応答':q&&q.kind!=='exchange'?ruleName(q.kind):q?'札を交換':'あなたの番':v.winners.includes(v.seat)?'上がりました':names[v.turn]+'の番'}</b>
      {solo&&on&&enabled&&<button className="df-help" disabled={busy} onClick={help}><Lightbulb size={17}/>ヒント</button>}
      <small>手札 {v.hand.length}枚</small>
    </div>
    {enabled&&<p className="df-instructions" role="status">{info}</p>}
    {enabled&&q?.pool&&<div className="df-choice-list" role="group" aria-label={q.kind==='bomb'?'捨てる数字':'公開された捨て札'}>
      {q.pool.map(c=><button key={c} disabled={busy} aria-pressed={pool.includes(c)}
        onClick={()=>{suggest(null);pick(selected(pool,c,q.count))}}>
        {q.kind==='bomb'?face(c):<Card id={c} mini/>}</button>)}
    </div>}
    {enabled&&q?.targets&&<div className="df-options df-targets">{q.targets.map(i=><button key={i}
      aria-pressed={target===i} disabled={busy} onClick={()=>{suggest(null);point(i)}}>{names[i]}</button>)}</div>}
    <div className="df-hand" role="group" aria-label="手札">
      {v.hand.map(c=>{
        const selected=chosen.includes(c)
        const counterOK=q?.kind!=='counter'||q.count>0&&rank(c)===4||q.diamond&&c===18
        return <button key={c} aria-pressed={selected} aria-label={label(c)} title={label(c)}
          data-card={c} disabled={!usable(c)||!counterOK} onClick={()=>press(c)}>
          <Card id={c}/>{selected&&<i aria-hidden="true"><Check size={13}/></i>}
        </button>
      })}
    </div>
    {enabled&&<>
      {matches.length>1&&<div className="df-options df-variants" role="group" aria-label="出し方">
        {matches.map(x=><button key={x.key} onClick={()=>{setVariant(x.key);suggest(null);avoid(false)}}
          aria-pressed={play===x}>{playName(v,x)}</button>)}
      </div>}
      {fx?.optional&&<label className="df-revolution"><input type="checkbox" checked={!decline}
        onChange={e=>{avoid(!e.target.checked);suggest(null)}}/>革命する</label>}
      {hint&&<p className="df-hint"><Lightbulb size={18}/>{hint.move.key===pass?(q?'見送りがおすすめ。':'パスがおすすめ。'):''}{hint.reason}</p>}
      {warning&&<p className="df-warning" role="alert">{ruleName(warning)}。このままだと反則上がりです。</p>}
      <div className="df-actions">
        <button className="sub df-undo" aria-label="選び直す" disabled={busy||!(chosen.length||pool.length||hint||target!==undefined)} onClick={clear}><Undo2 size={19}/></button>
        {(!q||q.optional)&&<button className="sub" data-recommended={hint?.move.key===pass} disabled={busy||!q&&!v.pile}
          onClick={()=>send({key:pass})}>{q?'見送る':'パス'}</button>}
        <button className="primary" data-recommended={!!action&&hint?.move.key===action} disabled={!ready||busy} onClick={submit}>
          {q?verbs[q.kind]:'出す'}</button>
      </div>
    </>}
  </section>
}
