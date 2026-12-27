import {useState} from 'react'
import {ChevronRight} from 'lucide-react'
import {actionNames} from '../../lib/mahjong/actions'
import {roundName,seatAt,wind,type Seat} from '../../lib/mahjong/model'
import {meldName,name,nextDora,tiles} from '../../lib/mahjong/tiles'
import type {View} from '../../lib/mahjong/view'
import {Modal} from '../Modal'
import {Faces,Tile} from './Tile'

export const defaultNames=(seat:Seat,people=1,shared=false)=>[0,1,2,3].map(s=>shared&&s<people?
  'プレイヤー'+(s+1):!shared&&s===seat?'あなた':'CPU '+(shared?s-people+1:s<seat?s+1:s))

export function Melds({melds}:{melds:string[]}){
  return <div className="mj-melds">{melds.map((m,i)=>{
    const faces=tiles(m),taken=m.search(/[+=-]/)-2
    return <span key={i} role="group" aria-label={meldName(m)}>
      {faces.map((f,j)=><Tile key={j} tile={f} className={taken===j?'mj-taken':''}/>)}
    </span>
  })}</div>
}

export function lastMove(v:View,names:string[]){
  const last=v.last
  if(!last)return '東家からスタート'
  const type=last.type
  const verb=type==='discard'?'打牌':type==='resign'?'投了':actionNames[type as keyof typeof actionNames]
  return names[last.seat]+'の'+verb+(last.tile?'・'+name(last.tile):'')
}
function River({v,seat}:{v:View;seat:Seat}){
  const river=v.hands[seat].river
  const latest=v.last?.seat===seat&&(v.last.type==='discard'||v.last.type==='riichi')
  return <div className="mj-river">{river.map((d,i)=>
    <span key={i} className={(d.riichi?'declared ':'')+(d.called?'claimed ':'')+(latest&&i===river.length-1?'latest':'')}
      title={name(d.tile)+(d.riichi?' リーチ':'')+(d.called?' 鳴かれた牌':'')}>
      <Tile tile={d.tile}/>
    </span>)}</div>
}

export function Felt({v,names,highlight}:{v:View;names:string[];highlight?:Seat}){
  const [zoom,setZoom]=useState<Seat|null>(null)
  const pos=['bottom','right','across','left']
  const turn=(s:Seat)=>!v.result&&!v.responding&&s===v.turn
  return <section className="mj-felt" aria-label="麻雀卓">
    <div className="mj-scorebar">
      <div><strong>{roundName(v.number)}</strong><small>{v.honba}本場　供託 {v.sticks}</small></div>
      <button className="mj-dora" aria-label="ドラ表示牌を確認" onClick={()=>setZoom(v.seat)}>
        <span>ドラ表示</span><Faces items={v.indicators}/>
      </button>
      <div><span>残り</span><strong>{v.left}<small>枚</small></strong></div>
    </div>
    <div className="mj-field">
      <div className="mj-compass" aria-hidden="true"><i/><span>◆</span><i/></div>
      {[0,1,2,3].map(i=>{
        const s=seatAt(i+v.seat),h=v.hands[s]
        return <button key={s} className={'mj-place '+pos[i]+(turn(s)?' active':'')+(highlight===s?' marking':'')}
          aria-label={wind(s,v.dealer)+'家 '+names[s]+'の捨て牌を拡大'} onClick={()=>setZoom(s)}>
          <div className="mj-seat-tag">
            <i>{wind(s,v.dealer)}</i><b>{names[s]}</b><span>{v.points[s].toLocaleString('ja-JP')}</span>
          </div>
          {h.riichi>0&&<div className="mj-reach">{h.riichi===2?'ダブル':''}リーチ</div>}
          {i>0&&h.count>0&&!v.shown?.[s]&&<div className="mj-backs" aria-label={'伏せ牌'+h.count+'枚'}>
            {Array.from({length:h.count},(_,j)=><i key={j}/>)}
          </div>}
          <Melds melds={h.melds}/>
          <River v={v} seat={s}/>
        </button>
      })}
    </div>
    <div className="mj-river-caption"><span>{lastMove(v,names)}</span><small>席を押すと拡大</small></div>
    {zoom!==null&&<Modal title={wind(zoom,v.dealer)+'家・'+names[zoom]} close={()=>setZoom(null)}>
      <div className="mj-zoom">
        <h3>捨て牌</h3>
        <River v={v} seat={zoom}/>
        {!v.hands[zoom].river.length&&<p>まだ捨て牌はありません。</p>}
        <small>金色はリーチ宣言。薄い牌は鳴かれた牌です。</small>
        {v.hands[zoom].melds.length>0&&<><h3>鳴き・暗槓</h3><Melds melds={v.hands[zoom].melds}/></>}
        <h3>表示牌とドラ</h3>
        <div className="mj-example">{v.indicators.map((t,i)=><span key={i}>
          <Tile tile={t}/><ChevronRight size={16}/><Tile tile={nextDora(t)}/>
        </span>)}</div>
        <p>矢印の右側がドラです。上がると1枚につき1翻加算されます。</p>
      </div>
    </Modal>}
  </section>
}
