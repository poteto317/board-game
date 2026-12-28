import {useState} from 'react'
import {Bot,ChevronLeft,GraduationCap,Hand,Keyboard,Play,Smartphone,Trophy} from 'lucide-react'
import type {Level} from '../../lib/cpu/level'
import type {Mode} from '../../lib/hockey/match'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {usePlayer} from '../usePlayer'
import {Arena} from './Arena'
import {HockeyArt} from './Art'
import type {GameSound} from './useRink'

export type HockeyPanel='hockey'|'hockey-cpu'|'hockey-learn'
type Props={initial:HockeyPanel;close:()=>void;blocked:boolean;sound:GameSound}

export function Hockey({initial,close,blocked,sound}:Props){
  const [setup,choose]=useState<'cpu'|'duo'|null>(initial==='hockey-cpu'?'cpu':null)
  const [level,setLevel]=useState<Level>('normal')
  const [mode,play]=useState<Mode|null>(initial==='hockey-learn'?'lesson':null)
  const [round,restart]=useState(0)
  const player=usePlayer()
  function menu(){play(null);choose(null)}
  if(mode)return <Arena key={round} mode={mode} blocked={blocked} sound={sound} menu={menu}
    again={()=>restart(n=>n+1)} close={close}/>
  return <Modal key={setup??'menu'} title="エアホッケー" close={setup?menu:close}>
    <div className="modes hockey">
      <HockeyArt/>
      {!setup?<div className="mode-list">
        <button className="cpu-entry" onClick={()=>choose('cpu')}><Bot/><span>
          <b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small>
        </span></button>
        <button className="mode" onClick={()=>choose('duo')}><Smartphone/><span>
          <b>1台で遊ぶ</b><small>2人で同時に打ち合う</small>
        </span></button>
      </div>:<>
        {setup==='cpu'&&<div className="solo-setup">
          <h3>CPUの強さ</h3>
          <LevelPicker level={level} choose={setLevel}/>
        </div>}
        <div className="hk-tips">
          <p><Hand/>{setup==='cpu'?'青いマレットをドラッグ。横画面では左側、縦画面では下側が自分の陣地です。':'横画面は左が青、右が赤。縦画面は下が青、上が赤。2人で同時に自陣をドラッグします。'}</p>
          <p><Keyboard/>{setup==='cpu'?'矢印キーでも操作できます。':'青は矢印キー、赤はWASDキーでも動かせます。'}</p>
          <p><Trophy/>金色のパックを相手のゴールへ。先に5点取ったら勝ち！</p>
        </div>
        <button className="primary" onClick={()=>play(setup==='cpu'?level:'duo')}><Play size={18} fill="currentColor"/>試合開始</button>
        {(!player||setup==='duo')&&<small className="hk-note">{setup==='duo'?'1台での対戦は':'ゲストの対戦は'}記録に残りません。</small>}
      </>}
      <div className="mode-guides">
        {setup&&<button className="link" onClick={menu}><ChevronLeft size={17}/>戻る</button>}
        <button className="link" onClick={()=>play('lesson')}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
