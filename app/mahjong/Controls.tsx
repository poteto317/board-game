import {useHintDisplay} from '../Settings'
import {useState} from 'react'
import {Compass,Lightbulb,Undo2} from 'lucide-react'
import {actionNames,furiten,waits,type Option} from '../../lib/mahjong/actions'
import {advise,type Advice} from '../../lib/mahjong/advice'
import {name,tiles,type Tile as Face} from '../../lib/mahjong/tiles'
import type {View} from '../../lib/mahjong/view'
import {HandGuide,type GuideControl,type Mark} from './HandGuide'
import {Tile,Faces} from './Tile'

type Pick={tile:Face;drawn:boolean;index:number}
type RackProps={v:View;pick?:(p:Pick)=>void;selected?:number;hint?:Option;mark?:Face;markIndex?:number;locked?:boolean}
export function Rack({v,pick,selected,hint,mark,markIndex,locked}:RackProps){
  const hand=v.own
  const all=hand.draw?[...hand.tiles,hand.draw]:hand.tiles
  return <div className="mj-rack" role="group" aria-label="手牌">
    {all.map((tile,i)=>{
      const drawn=i===hand.tiles.length
      const hintTarget=hint?.type==='discard'||hint?.type==='riichi'?hint.tile===tile&&hint.drawn===drawn:
        hint?.meld?tiles(hint.meld).includes(tile):false
      const active=v.options.some(o=>o.type==='discard'&&o.tile===tile&&o.drawn===drawn)
      const ready=v.options.some(o=>o.type==='riichi'&&o.tile===tile&&o.drawn===drawn)
      const css=(ready?' ready':'')+(selected===i?' selected':'')+(drawn?' drawn':'')+(hintTarget?' is-hint':'')+(tile===mark?' marked':'')+(i===markIndex?' hg-mark':'')
      const content=<>{drawn&&<span className="mj-draw-label">ツモ</span>}<Tile tile={tile}/></>
      return pick?<button key={i} type="button" disabled={locked||!active} className={css} aria-pressed={selected===i}
        aria-label={(drawn?'ツモ牌 ':'手牌 ')+name(tile)+' '+(i+1)+'枚目'+(markIndex===i?' ガイドの候補':'')} onClick={()=>pick({tile,drawn,index:i})}>{content}</button>:
        <span className={css} key={i}>{content}</span>
    })}
  </div>
}

function discardWaits(v:View,chosen:Pick){
  const own=v.own
  const tiles=own.draw?[...own.tiles,own.draw]:own.tiles.slice()
  const [tile]=tiles.splice(chosen.index,1)
  const h={...own,tiles,draw:undefined,river:[...own.river,{tile}]}
  const waiting=waits(h)
  return {waiting,blocked:furiten(h,waiting)}
}
export function WaitInfo({v}:{v:View}){
  return <>
    {v.waiting.length>0&&<div className="mj-waits"><b>待ち</b><Faces items={v.waiting}/>
      {v.blocked&&<span>フリテン・ロン不可。ツモなら上がれます</span>}</div>}
    {v.noYaku&&<p className="mj-warning">形はそろいましたが役がありません。ドラだけでは上がれません。</p>}
  </>
}

type ControlProps={v:View;act:(k:string)=>void;solo:boolean;disabled:boolean;undo?:()=>void;guide?:GuideControl}
export function Controls({v,act,solo,disabled,undo,guide}:ControlProps){
  const [chosen,choose]=useState<Pick>()
  const [enabled,hint,showHint]=useHintDisplay<Advice|undefined>(undefined)
  const [marked,mark]=useState<Mark>()
  const point=guide&&marked
  const selected=(type:'discard'|'riichi')=>v.options.find(o=>o.type===type&&o.tile===chosen?.tile&&o.drawn===chosen?.drawn)
  const discard=selected('discard'),ready=selected('riichi')
  const canSelect=v.options.some(o=>o.type==='discard')
  const specials=v.options.filter(o=>o.type!=='discard'&&o.type!=='riichi')
  const canReach=v.options.some(o=>o.type==='riichi')
  return <div className="mj-controls">
    <div className="mj-hand-head">
      <b>{v.options.length?v.responding?'鳴き・ロンの選択':v.own.riichi?'リーチ中':'あなたの手番':'あなたの手牌'}</b>
      <div>{solo&&undo&&<button disabled={disabled} className="mj-minor" onClick={undo}><Undo2 size={16}/>待った</button>}
        {enabled&&solo&&!!v.options.length&&<button disabled={disabled} className="mj-minor"
          onClick={()=>{mark(undefined);showHint(hint?undefined:advise(v))}}>
          <Lightbulb size={16}/>{hint?'閉じる':'ヒント'}</button>}
        {guide&&<button className="mj-minor hg-open" onClick={guide.open}><Compass size={16}/>手牌ガイド</button>}
      </div>
    </div>
    <Rack v={v} pick={canSelect?p=>{choose(p);mark(undefined)}:undefined} locked={disabled}
      selected={chosen?.index} hint={hint?.option} markIndex={point?.index}/>
    {point&&<div className="hg-mark-note" role="status">
      <span>▼ {point.title}の候補
        {chosen&&chosen.index!==point.index&&' ・ 選択中の牌は別です'}</span>
      <button onClick={()=>mark(undefined)}>印を消す</button>
    </div>}
    {guide?.shown&&<HandGuide v={v} close={guide.close} mark={p=>{showHint(undefined);mark(p);guide.close()}}/>}
    <WaitInfo v={chosen&&discard?{...v,...discardWaits(v,chosen)}:v}/>
    {hint&&<div className="mj-advice" role="status">
      {hint.option.tile&&<Tile tile={hint.option.tile}/>}<div><b>おすすめ　{hint.option.type==='discard'?'この牌を切る':actionNames[hint.option.type]}</b>
        <p>{hint.reason}</p></div>
    </div>}
    {canSelect&&!discard&&<p className="mj-instruction">{canReach?'金色の下線が付いた牌を切るとリーチできます。':
      v.own.riichi?'右端のツモ牌を選んでください。':'切りたい牌を1枚選んでください。'}</p>}
    <div className="mj-actions">
      {discard&&<div className="mj-commit">
        <button className="primary" onClick={()=>act(discard.key)} disabled={disabled} aria-label="この牌を切る">
          <Tile tile={discard.tile!}/>この牌を切る</button>
        {ready&&<button className={'mj-gold'+(hint?.option.key===ready.key?' is-hint':'')} disabled={disabled} onClick={()=>act(ready.key)}>リーチ</button>}
        <button className="mj-minor" disabled={disabled} onClick={()=>choose(undefined)}>選び直す</button>
      </div>}
      {specials.map(o=><button key={o.key} disabled={disabled} onClick={()=>act(o.key)} data-mj-action={o.type}
        className={(o.type==='pass'||o.type==='abort'?'sub':'mj-gold')+(hint?.option.key===o.key?' is-hint':'')}>
        {o.meld?<Faces items={tiles(o.meld)}/>:o.tile?<Tile tile={o.tile}/>:null}{actionNames[o.type]}</button>)}
    </div>
  </div>
}
