import {useState} from 'react'
import {Bot,ChevronLeft,Globe,GraduationCap,LogIn,Play,Smartphone,UserRound,UsersRound} from 'lucide-react'
import {levelNames,type Level} from '../../lib/cpu/level'
import type {GameSound} from '../hockey/useRink'
import type {Table} from '../useFriends'
import {usePlayer} from '../usePlayer'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {BowlingArt} from './Art'
import {Local} from './Local'
import type {Mode} from './useLocal'

export type BowlingPanel='bowling'|'bowling-cpu'|'bowling-learn'
type Props={initial:BowlingPanel;t:Table;sound:GameSound;blocked:boolean}
type Setup='cpu'|'shared'
const skill={easy:'ねらいが大きくぶれます',normal:'いくつかの投げ方を比べます',hard:'ほぼねらい通りに投げます'}

function Menu({t,choose,solo}:{t:Table;choose:(setup:Setup)=>void;solo:()=>void}){
  const member=usePlayer()
  return <div className="mode-list">
    <button className="mode" disabled={t.busy} onClick={solo}><UserRound/>
      <span><b>ひとりで遊ぶ</b><small>10フレームで高得点をねらおう</small></span>
    </button>
    <button className="cpu-entry" disabled={t.busy} onClick={()=>choose('cpu')}><Bot/>
      <span><b>CPUと対戦</b><small>3段階の強さ</small></span>
    </button>
    <button className="mode" disabled={t.busy} onClick={()=>choose('shared')}><Smartphone/>
      <span><b>1台で遊ぶ</b><small>2〜4人で順番に投げる</small></span>
    </button>
    <button className="mode-friend" disabled={t.busy} onClick={()=>t.show('bw-friend')}><UsersRound/>
      <span><b>フレンドを招待</b><small>2人で対戦{!member&&'・ログインが必要'}</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={t.createBowling}><Globe/>
      <span><b>部屋をつくる</b><small>番号やQRで招待</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={()=>t.show('join')}><LogIn/>
      <span><b>部屋に参加</b><small>6桁の番号を入力</small></span>
    </button>
  </div>
}

export function Bowling({initial,t,sound,blocked}:Props){
  const [setup,choose]=useState<Setup|null>(initial==='bowling-cpu'?'cpu':null)
  const [level,setLevel]=useState<Level>('normal')
  const [people,setPeople]=useState(2)
  const [mode,play]=useState<Mode|null>(initial==='bowling-learn'?'lesson':null)
  const [round,restart]=useState(0)
  const member=usePlayer()
  const close=()=>t.show(null)
  function menu(){play(null);choose(null)}
  if(mode)return <Local key={mode+round} options={{mode,level,people}} sound={sound} blocked={blocked}
    home={close} menu={menu} again={()=>restart(n=>n+1)}/>
  return <Modal key={setup??'menu'} title={setup==='cpu'?'CPUと対戦':setup?'1台で遊ぶ':'ボウリング'} close={setup?menu:close}>
    <div className="modes memory bowling">
      <BowlingArt/>
      {!setup?<Menu t={t} choose={choose} solo={()=>play('solo')}/>:<>
        {setup==='cpu'?<div className="solo-setup"><h3>CPUの強さ</h3>
          <LevelPicker level={level} choose={setLevel}/>
          <small>{levelNames[level]}CPUは{skill[level]}。</small>
        </div>:<div className="mm-options" role="group" aria-label="遊ぶ人数">
          <h3>遊ぶ人数</h3>
          {[2,3,4].map(n=><button key={n} aria-pressed={n===people} onClick={()=>setPeople(n)}>{n}人</button>)}
        </div>}
        <p>1フレームずつ交代し、10フレームの合計点が高い人の勝ちです。{setup==='cpu'?'あなた':'1番'}から投げます。</p>
        <button className="primary" onClick={()=>play(setup)}><Play size={18} fill="currentColor"/>ゲーム開始</button>
        <small className="mm-note">{setup==='cpu'&&member?'対戦成績に勝敗と得点が残ります。':'このゲームの結果は保存されません。'}</small>
      </>}
      {t.error&&<p role="alert" className="error">{t.error}</p>}
      <div className="mode-guides">
        {setup&&<button className="link" onClick={menu}><ChevronLeft size={17}/>戻る</button>}
        <button className="link" disabled={t.busy} onClick={()=>play('lesson')}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
