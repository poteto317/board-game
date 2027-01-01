import {usePlayer} from './usePlayer'
import {useState} from 'react'
import {GitBranch,Play} from 'lucide-react'
import {titles,sideName,type Position,type Side} from '../lib/game'
import {type Opponent,type Strength} from '../lib/cpu/level'
import {ladderOf} from '../lib/cpu/ladder'
import {strengthOf} from '../lib/cpu/opponent'
import {Modal} from './Modal'
import {LadderPicker} from './LadderPicker'
import {LevelPicker,SidePicker} from './Solo'
import type {useTable} from './useTable'
import {savedPractice} from '../lib/player/localGames'

type Props={t:ReturnType<typeof useTable>;pos:Position;choice?:Partial<Strength>;human?:Side;close:()=>void}

export function Practice({t,pos,choice,human,close}:Props){
  const player=usePlayer()
  const {kind,ply,turn}=pos
  const [cpu,set]=useState<Opponent>({human:human??turn,...strengthOf({...choice,level:choice?.level??'normal'})})
  const [replace,setReplace]=useState<number>()
  function start(){
    const existing=savedPractice(kind)
    if(existing){setReplace(existing.pos.ply);return}
    t.startPractice(pos,cpu)
  }
  if(replace!==undefined)return <Modal className="replace-practice" title="練習を入れ替えますか？" close={()=>setReplace(undefined)}>
    <p>中断した{titles[kind]}の練習（{replace}手目）を上書きします。通常のCPU対戦と元の棋譜は残ります。</p>
    <div className="row">
      <button className="sub" onClick={()=>setReplace(undefined)}>キャンセル</button>
      <button className="primary" onClick={()=>t.startPractice(pos,cpu)}>入れ替える</button>
    </div>
  </Modal>
  return <Modal className="practice-dialog" title="この局面からCPUと対戦" close={close}>
    <div className={'solo-setup '+kind}>
      <div className="practice-start">
        <GitBranch size={21}/><b>{titles[kind]}{pos.go?' '+pos.go.n+'路':''}</b>
        <span>{ply?ply+'手目の後':'初期局面'}・{sideName(kind,turn)}の番</span>
      </div>
      <section>
        <h3>CPUの強さ</h3>
        {ladderOf(kind)?<LadderPicker kind={kind} cpu={cpu} choose={value=>set({...value,human:cpu.human})}/>:
          <LevelPicker level={cpu.level} choose={level=>set({...cpu,level})}/>}
      </section>
      <section>
        <h3>あなたの手番</h3>
        <SidePicker kind={kind} human={cpu.human} choose={human=>set({...cpu,human})}/>
        <p className="cpu-hint" aria-live="polite">次の手は{cpu.human===turn?'あなた':'CPU'}です。</p>
      </section>
      <p>{player?'元の棋譜は残ります。練習の成績と中断データは通常のCPU対戦と分けて保存します。':'ゲストの練習は保存されません。練習を始めると元の対局には戻れません。'}</p>
      <button className="primary start-cpu" onClick={start}><Play size={18} fill="currentColor"/>練習を始める</button>
    </div>
  </Modal>
}
