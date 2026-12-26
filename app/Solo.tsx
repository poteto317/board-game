import {useState} from 'react'
import {Check,History,Play} from 'lucide-react'
import {games,sideName,titles,type Kind,type Side} from '../lib/game'
import {levelNames,levels,type Level} from '../lib/cpu/level'
import {goSizes} from '../lib/go'
import {lastOpponent,type useTable} from './useTable'
import {Art} from './Pieces'
import {Modal} from './Modal'
import {byLevel,rateText} from '../lib/results'

type Props={t:ReturnType<typeof useTable>}
export function Bot({level='normal'}:{level?:Level}){
  return <svg aria-hidden="true" className={'bot '+level} viewBox="0 0 64 54" fill="none">
    <g fill="currentColor">
      <path d="M30 13V5h4v8z"/><circle cx="32" cy="5.5" r="4.4"/>
      <rect x="1" y="23" width="11" height="18" rx="5"/>
      <rect x="52" y="23" width="11" height="18" rx="5"/>
      <rect x="7" y="11" width="50" height="40" rx="14"/>
    </g>
    <path d="M9 43q3 8 12 8h22q9 0 12-8-4 4-12 4H21q-8 0-12-4" fill="#252144" opacity=".24"/>
    <path d="M16 16q2-2 8-2h8" stroke="white" strokeWidth="2" opacity=".6" strokeLinecap="round"/>
    <rect x="12" y="19" width="40" height="24" rx="10" fill="#24213d"/>
    <g stroke="currentColor" strokeWidth="4.5" strokeLinecap="round">
      {level==='easy'?<path d="M19 32q4-8 8 0m10 0q4-8 8 0"/>:
        level==='hard'?<path d="m19 27 8 5m10 0 8-5"/>:<path d="M23 27v6m18-6v6"/>}
    </g>
    <path d={level==='hard'?'M29 36h6':'M29 35q3 4 6 0'} stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}
export function Sizes({t}:Props){
  return <div className="go-options">
    <div><b>碁盤のサイズ</b><small>コミ 6目半</small></div>
    <div className="sizes" role="group" aria-label="碁盤のサイズ">
      {goSizes.map(n=><button key={n} className="sub" aria-pressed={n===t.goSize} disabled={t.busy} onClick={()=>t.setGoSize(n)}>{n}路</button>)}
    </div>
  </div>
}
export function SoloList({t}:Props){
  return <Modal title="CPUと対戦" close={()=>t.show(null)}>
    <div className="solo-list">
      {games.map(kind=>{
        const saved=t.solos.find(s=>!s.practice&&s.pos.kind===kind)
        return <button key={kind} className={'solo-game '+kind} onClick={()=>t.open(kind,true)}>
          <Art kind={kind}/><b>{titles[kind]}</b>
          {saved&&<small><History size={15}/>{saved.pos.ply}手</small>}
          <Play size={18} fill="currentColor"/>
        </button>
      })}
    </div>
  </Modal>
}
export function LevelPicker({level,choose}:{level:Level;choose:(level:Level)=>void}){
  return <div className="levels" role="group" aria-label="CPUの強さ">
    {levels.map(l=><button key={l} className={'level '+l} aria-pressed={level===l} onClick={()=>choose(l)}>
      <Bot level={l}/>{levelNames[l]}{level===l&&<Check size={16} strokeWidth={3} aria-hidden="true"/>}
    </button>)}
  </div>
}
export function SidePicker({kind,human,choose}:{kind:Kind;human:Side;choose:(side:Side)=>void}){
  return <div className="side-picker" role="group" aria-label="あなたの手番">
    {([0,1] as const).map(s=><button className="sub" key={s} aria-pressed={human===s} onClick={()=>choose(s)}>
      {s===0?'先手':'後手'}{kind!=='shogi'&&<small>{sideName(kind,s)}</small>}
      {human===s&&<Check size={17} strokeWidth={3} aria-hidden="true"/>}
    </button>)}
  </div>
}
const hints={
  reversi:'角をねらい、相手の置ける場所を減らします。',
  chess:'駒の損得に加え、相手の応手や詰みも読みます。',
  gomoku:'複数の方向から同時に五目をねらいます。',
  go:'相手の応手を読み、石を助けたり切ったりします。',
  shogi:'駒の損得や王手、持ち駒を打つ手も読みます。'
}
export function SoloSetup({t}:Props){
  const kind=t.selected
  const [{level,human},setOptions]=useState(()=>lastOpponent(kind))
  const [confirm,setConfirm]=useState(false)
  const scores=byLevel(t.results.rows.filter(r=>r.kind===kind),level)
  const saved=t.solos.find(s=>!s.practice&&s.pos.kind===kind)
  if(confirm&&saved)return <Modal title="新しく始めますか？" close={()=>setConfirm(false)}>
    <p>{titles[kind]}のCPU対戦（{saved.pos.ply}手目）を上書きします。対戦成績はそのまま残ります。</p>
    <div className="row"><button className="sub" onClick={()=>setConfirm(false)}>キャンセル</button>
      <button className="primary replace-game" onClick={()=>t.startLocal({level,human})}>新しく始める</button></div>
  </Modal>
  return <Modal title={titles[kind]+'・CPU対戦'} close={()=>t.show(null)}>
    <div className={'solo-setup '+kind}>
      {saved&&<button className="resume-cpu" onClick={()=>t.saveLocal(saved)}>
        <History size={20}/>続きから遊ぶ <small>{saved.pos.go?saved.pos.go.n+'路・':''}{levelNames[saved.cpu!.level]}・{saved.pos.ply}手</small>
      </button>}
      <section>
        <h3>CPUの強さ</h3>
        <LevelPicker level={level} choose={level=>setOptions({level,human})}/>
        <p className="cpu-hint" aria-live="polite">{level==='easy'?'まずは気軽に。ルールを覚えたい人向け。':level==='normal'?'攻めと守りを練習したい人向け。':hints[kind]}</p>
        {scores.played>0&&<div className="personal-best" aria-live="polite"><b>これまでの成績</b><span>{scores.wins}勝 {scores.losses}敗 {scores.draws}分</span><strong>勝率 {rateText(scores)}</strong></div>}
      </section>
      <section>
        <h3>あなたの手番</h3>
        <SidePicker kind={kind} human={human} choose={human=>setOptions({level,human})}/>
      </section>
      {kind==='go'&&<Sizes t={t}/>}
      <button className="primary start-cpu" onClick={()=>saved?setConfirm(true):t.startLocal({level,human})}>
        <Play size={18} fill="currentColor"/>{saved?'新しく始める':'対戦を始める'}
      </button>
      <button className="link change-mode" onClick={()=>t.show(t.quick?'cpu-list':'pick')}>{t.quick?'ゲームを選び直す':'対戦方法を選び直す'}</button>
    </div>
  </Modal>
}
