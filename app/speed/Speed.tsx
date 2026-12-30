import {useState} from 'react'
import {Bot,Globe,LoaderCircle,LogIn,UsersRound,ChevronLeft,GraduationCap,Hand,Keyboard,Play,Smartphone,Trophy} from 'lucide-react'
import type {Level} from '../../lib/cpu/level'
import type {GameSound} from '../hockey/useRink'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {usePlayer} from '../usePlayer'
import {SpeedArt} from './Art'
import {Lesson} from './Lesson'
import {LocalArena} from './LocalArena'
import type {Mode} from './local'

export type SpeedPanel='speed'|'speed-cpu'|'speed-learn'
type Props={
  initial:SpeedPanel;blocked:boolean;sound:GameSound;busy:boolean;error:string
  close:()=>void;create:()=>void;invite:()=>void;join:()=>void
}

export function Speed({initial,close,blocked,sound,busy,error,create,invite,join}:Props){
  const [setup,choose]=useState<'cpu'|'duo'|null>(initial==='speed-cpu'?'cpu':null)
  const [level,setLevel]=useState<Level>('normal')
  const [learn,lesson]=useState(initial==='speed-learn')
  const [mode,play]=useState<Mode|null>(null)
  const [round,restart]=useState(0)
  const player=usePlayer()
  function menu(){play(null);choose(null)}
  if(learn)return <Lesson sound={sound} blocked={blocked} back={()=>lesson(false)}/>
  if(mode)return <LocalArena key={round} mode={mode} sound={sound} blocked={blocked} again={()=>restart(n=>n+1)} menu={menu} close={close}/>
  return <Modal key={setup??'menu'} title="スピード" close={setup?menu:close}>
    <div className="modes speed">
      <SpeedArt/>
      {!setup?<div className="mode-list">
        <button className="cpu-entry" disabled={busy} onClick={()=>choose('cpu')}><Bot/><span>
          <b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small>
        </span></button>
        <button className="mode" disabled={busy} onClick={()=>choose('duo')}><Smartphone/><span>
          <b>1台で遊ぶ</b><small>2人で向かい合って、同時にプレイ</small>
        </span></button>
        <button className="mode-friend" disabled={busy} onClick={invite}><UsersRound/><span>
          <b>フレンドを招待</b><small>部屋番号なしで対戦{!player&&'・ログインが必要'}</small>
        </span></button>
        <button className="mode online" disabled={busy} onClick={create}>{busy?<LoaderCircle className="spin"/>:<Globe/>}<span>
          <b>部屋をつくる</b><small>部屋番号やQRコードで友だちを招待</small>
        </span></button>
        <button className="mode online" disabled={busy} onClick={join}><LogIn/><span>
          <b>部屋に参加</b><small>届いた6桁の部屋番号を入力</small>
        </span></button>
      </div>:<>
        {setup==='cpu'&&<div className="solo-setup"><h3>CPUの強さ</h3><LevelPicker level={level} choose={setLevel}/></div>}
        <div className="sp-tips">
          <p><Trophy/>台と1つ違う数字を出そう。KとAもつながるよ。先に残り0枚にした人の勝ち！</p>
          <p><Hand/>{setup==='duo'?'下が赤、上が黒。札を選び、台の自分に近い半分をタップ。ドラッグなら台のどこでもOK。':'札を選んでから台をタップ。または札を台までドラッグ。出せる間は続けて置けます。'}</p>
          <p><Keyboard/>{setup==='duo'?'下は 1〜4 と ← →、上は Q W E R と A D。':'1〜4 で札、← → で台を指定できます。'}</p>
        </div>
        <button className="primary" onClick={()=>play(setup==='cpu'?level:'duo')}><Play size={18} fill="currentColor"/>試合開始</button>
        {(!player||setup==='duo')&&<small className="sp-note">{setup==='duo'?'1台での対戦は':'ゲストの対戦は'}記録に残りません。</small>}
      </>}
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="mode-guides">
        {setup&&<button className="link" onClick={menu}><ChevronLeft size={17}/>戻る</button>}
        <button className="link" disabled={busy} onClick={()=>lesson(true)}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
