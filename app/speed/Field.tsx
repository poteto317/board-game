import {Zap,Layers3} from 'lucide-react'
import {other,type Side} from '../../lib/common'
import {label} from '../../lib/daifugo/cards'
import {left,type Board,type Play,type Fault} from '../../lib/speed/match'
import type {GameSound} from '../hockey/useRink'
import {Paper} from './Art'
import {useHands} from './useHands'

type Props={
  board:Board;seat:Side;duo?:boolean;disabled?:boolean;lesson?:boolean
  sound:GameSound;opponent?:string;onPlay:(seat:Side,p:Play)=>Fault|null
}
const word=['赤','黒']
const symbol=['♥','♠']
const dest=['左','右']
const direction=(s:Side)=>word[s]+' '+symbol[s]
const name=(card:number)=>label(card).replace('♥','ハートの').replace('♦','ダイヤの').replace('♣','クラブの').replace('♠','スペードの')

export function Field({board:b,seat,duo=false,disabled=false,lesson=false,sound,opponent='相手',onPlay}:Props){
  const {choices,notice,bind}=useHands(b,seat,duo,disabled,sound,onPlay)
  function hand(s:Side){
    const far=seat!==s
    const active=!far||duo
    const selected=choices[s]
    const reset=b.stuck&&!b.ready[s]
    const who=duo?word[s]:far?opponent:'あなた'
    const status=notice[s]||(reset?'好きな札を '+(duo&&far?'左':dest[s])+'の台へ':
      b.stuck?b.flipAt!==null?'せーの！':'相手の準備待ち':selected?label(selected.card)+' → 台を選ぶ':null)
    const locked=disabled||b.ready[s]||b.winner!==null
    return <section className={'sp-seat '+(far?'far':'near')+(s?' black':' red')} data-seat={s} aria-label={who+'の札'}>
      <div className="sp-line">
        <span className="sp-owner"><i aria-hidden="true">{symbol[s]}</i><bdi>{who}</bdi></span>
        <div className={'sp-msg'+(notice[s]?' error-note':'')} role={active?'status':undefined}>
          {active?status:far&&b.stuck?'せーの！':''}
        </div>
        <span className="sp-total">残り <b>{left(b,s)}</b> 枚</span>
      </div>
      <div className="sp-rack">
        {b.hands[s].map((c,slot)=>{
          const key=far?'QWER'[slot]:String(slot+1)
          if(c===null)return <span key={slot} className="sp-hole" aria-hidden="true"/>
          if(!active)return <span key={slot} role="img" className="sp-card" data-card={c} aria-label={name(c)}><Paper id={c}/></span>
          return <button type="button" key={slot} className="sp-card" data-slot={slot} data-card={c}
            disabled={locked} aria-pressed={selected?.card===c} aria-label={word[s]+'の手札 '+name(c)}
            aria-keyshortcuts={key} {...bind(s,slot)}>
            <Paper key={c} id={c}/><kbd>{key}</kbd>
          </button>
        })}
      </div>
    </section>
  }
  function deck(s:Side){
    return <div className={'sp-stock '+(s?'black':'red')+(s===seat?'':' away')}>
      <div className="sp-back"><Zap size={21} fill="currentColor"/></div>
      <span><Layers3 aria-hidden="true"/>{direction(s)}の山</span>
      <b>{b.stock[s]}<small>枚</small></b>
    </div>
  }
  function pile(i:Side){
    const card=b.piles[i]
    const zone=(s:Side)=>{
      const hot=s===seat?i?'ArrowRight':'ArrowLeft':i?'D':'A'
      const text=duo?direction(s)+'の置き先 ':''
      return <button key={s} type="button" data-for={s} className={s?'black':'red'}
        aria-label={text+(duo&&s!==seat?dest[other(i)]:dest[i])+'の台 '+name(card)} aria-keyshortcuts={hot}
        disabled={disabled||b.winner!==null||b.ready[s]} {...bind(s,undefined,i)}>
        {duo&&<i>{symbol[s]}</i>}<kbd>{hot==='ArrowLeft'?'←':hot==='ArrowRight'?'→':hot}</kbd>
      </button>
    }
    return <div className="sp-pile" data-card={card} data-pile={i}>
      <Paper key={card} id={card} dual={duo}/>
      {duo&&zone(other(seat))}{zone(seat)}
    </div>
  }

  return <div className={'sp-field'+(duo?' duo':'')+(lesson?' school':'')} data-stuck={b.stuck}
    onContextMenu={e=>e.preventDefault()} onDragStart={e=>e.preventDefault()}>
    {hand(other(seat))}
    <div className="sp-center">
      {deck(0)}
      <div className="sp-bases">{pile(0)}<span className="sp-vs"><Zap fill="currentColor"/></span>{pile(1)}</div>
      {deck(1)}
    </div>
    {hand(seat)}
  </div>
}
