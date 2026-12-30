import {useState} from 'react'
import {Bot,ChevronLeft,Globe,GraduationCap,LogIn,Play,Smartphone,UserRound,UsersRound} from 'lucide-react'
import {levelNames,type Level} from '../../lib/cpu/level'
import type {Size} from '../../lib/memory/game'
import type {GameSound} from '../hockey/useRink'
import type {Table} from '../useFriends'
import {usePlayer} from '../usePlayer'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {MemoryArt} from './Art'
import {Local} from './Local'
import type {Mode,Options} from './useLocal'

export type MemoryPanel='memory'|'memory-cpu'|'memory-learn'
type Props={initial:MemoryPanel;t:Table;sound:GameSound;blocked:boolean}
const memorySize={easy:'直近の2枚',normal:'直近の8枚',hard:'見た札すべて'}
const modeTitle={solo:'ひとりで遊ぶ',cpu:'CPUと対戦',shared:'1台で遊ぶ',lesson:'チュートリアル'}
const sizes:Size[]=[12,24,52]

function Menu({t,choose}:{t:Table;choose:(mode:Mode)=>void}){
  const member=usePlayer()
  return <div className="mode-list">
    <button className="mode" disabled={t.busy} onClick={()=>choose('solo')}><UserRound/>
      <span><b>ひとりで遊ぶ</b><small>少ない手数で全ペアを見つけよう</small></span>
    </button>
    <button className="cpu-entry" disabled={t.busy} onClick={()=>choose('cpu')}><Bot/>
      <span><b>CPUと対戦</b><small>覚えられる枚数が違う3段階の強さ</small></span>
    </button>
    <button className="mode" disabled={t.busy} onClick={()=>choose('shared')}><Smartphone/>
      <span><b>1台で遊ぶ</b><small>2〜4人で順番にめくる</small></span>
    </button>
    <button className="mode-friend" disabled={t.busy} onClick={()=>t.show('mm-friend')}><UsersRound/>
      <span><b>フレンドを招待</b><small>2人で24枚の対戦{!member&&'・ログインが必要'}</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={t.createMemory}><Globe/>
      <span><b>部屋をつくる</b><small>24枚・番号やQRで招待</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={()=>t.show('join')}><LogIn/>
      <span><b>部屋に参加</b><small>6桁の番号を入力</small></span>
    </button>
  </div>
}

export function Memory({initial,t,sound,blocked}:Props){
  const [setup,choose]=useState<Mode|null>(initial==='memory-cpu'?'cpu':null)
  const [size,setSize]=useState<Size>(24)
  const [level,setLevel]=useState<Level>('normal')
  const [people,setPeople]=useState(2)
  const [mode,play]=useState<Mode|null>(initial==='memory-learn'?'lesson':null)
  const [round,restart]=useState(0)
  const member=usePlayer()
  const close=()=>t.show(null)
  function menu(){play(null);choose(null)}
  if(mode){
    const options:Options={mode,size,level,people}
    return <Local key={round} options={options} sound={sound} blocked={blocked}
      home={close} menu={menu} again={()=>restart(n=>n+1)}/>
  }
  return <Modal key={setup??'menu'} title={setup?modeTitle[setup]:'神経衰弱'} close={setup?menu:close}>
    <div className="modes memory">
      <MemoryArt/>
      {!setup?<Menu t={t} choose={choose}/>:<>
        {setup==='cpu'&&<div className="solo-setup"><h3>CPUの強さ</h3>
          <LevelPicker level={level} choose={setLevel}/>
          <small>{levelNames[level]}CPUは{memorySize[level]}を覚えます。</small>
        </div>}
        {setup==='shared'&&<div className="mm-options" role="group" aria-label="遊ぶ人数">
          <h3>遊ぶ人数</h3>
          {[2,3,4].map(n=><button key={n} aria-pressed={n===people} onClick={()=>setPeople(n)}>{n}人</button>)}
        </div>}
        <div className="mm-options" role="group" aria-label="札の枚数">
          <h3>札の枚数</h3>
          {sizes.map(n=><button key={n} aria-pressed={size===n} onClick={()=>setSize(n)}><b>{n}枚</b><small>{n/2}組</small></button>)}
        </div>
        <p>同じ数字の札を2枚見つけると、続けてめくれます。{size===52&&'同じ数字4枚のうち、どの2枚でもペアです。'}
          {setup==='solo'?'全組集めるまでの手数に挑戦！':(setup==='cpu'?'あなた':'1番')+'から始めて、獲得した組の多い人が勝ちです。'}</p>
        <button className="primary" onClick={()=>play(setup)}><Play size={18} fill="currentColor"/>ゲーム開始</button>
        <small className="mm-note">{setup==='cpu'&&member?'対戦成績に勝敗と獲得した組数が残ります。':'このゲームの結果は保存されません。'}</small>
      </>}
      {t.error&&<p role="alert" className="error">{t.error}</p>}
      <div className="mode-guides">
        {setup&&<button className="link" onClick={menu}><ChevronLeft size={17}/>戻る</button>}
        <button className="link" disabled={t.busy} onClick={()=>play('lesson')}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
