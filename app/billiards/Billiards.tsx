import {useState} from 'react'
import {Bot,ChevronLeft,Globe,GraduationCap,LogIn,Play,Smartphone,UserRound,UsersRound} from 'lucide-react'
import {levelNames,type Level} from '../../lib/cpu/level'
import type {GameSound} from '../hockey/useRink'
import type {Table} from '../useFriends'
import {usePlayer} from '../usePlayer'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {BilliardsArt} from './Art'
import {Local} from './Local'
import type {Mode} from './useLocal'

export type BilliardsPanel='billiards'|'billiards-cpu'|'billiards-learn'
type Props={initial:BilliardsPanel;t:Table;sound:GameSound;blocked:boolean}
const skill={easy:'ねらいが少しぶれます',normal:'いくつかの打ち方を比べます',hard:'ほぼねらい通りに打ちます'}

function Menu({t,setup,play}:{t:Table;setup:()=>void;play:(mode:Mode)=>void}){
  const member=usePlayer()
  return <div className="mode-list">
    <button className="mode" disabled={t.busy} onClick={()=>play('solo')}><UserRound/>
      <span><b>ひとりで遊ぶ</b><small>少ない打数で全部落とそう</small></span>
    </button>
    <button className="cpu-entry" disabled={t.busy} onClick={setup}><Bot/>
      <span><b>CPUと対戦</b><small>8ボール・3段階の強さ</small></span>
    </button>
    <button className="mode" disabled={t.busy} onClick={()=>play('shared')}><Smartphone/>
      <span><b>1台で遊ぶ</b><small>2人で交互に打つ</small></span>
    </button>
    <button className="mode-friend" disabled={t.busy} onClick={()=>t.show('bl-friend')}><UsersRound/>
      <span><b>フレンドを招待</b><small>2人で8ボール{!member&&'・ログインが必要'}</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={t.createBilliards}><Globe/>
      <span><b>部屋をつくる</b><small>番号やQRで招待</small></span>
    </button>
    <button className="mode online" disabled={t.busy} onClick={()=>t.show('join')}><LogIn/>
      <span><b>部屋に参加</b><small>6桁の番号を入力</small></span>
    </button>
  </div>
}

export function Billiards({initial,t,sound,blocked}:Props){
  // Only the CPU game has anything to choose before it starts.
  const [setup,choose]=useState(initial==='billiards-cpu')
  const [level,setLevel]=useState<Level>('normal')
  const [mode,play]=useState<Mode|null>(initial==='billiards-learn'?'lesson':null)
  const [round,restart]=useState(0)
  const member=usePlayer()
  const close=()=>t.show(null)
  function menu(){play(null);choose(false)}
  if(mode)return <Local key={mode+round} options={{mode,level}} sound={sound} blocked={blocked}
    home={close} menu={menu} again={()=>restart(n=>n+1)}/>
  return <Modal key={setup?'cpu':'menu'} title={setup?'CPUと対戦':'ビリヤード'} close={setup?menu:close}>
    <div className="modes memory billiards">
      <BilliardsArt/>
      {!setup?<Menu t={t} setup={()=>choose(true)} play={play}/>:<>
        <div className="solo-setup"><h3>CPUの強さ</h3>
          <LevelPicker level={level} choose={setLevel}/>
          <small>{levelNames[level]}CPUは{skill[level]}。</small>
        </div>
        <p>あなたのブレイクから始めて、自分の球を全部落とした後に8番を落とせば勝ちです。</p>
        <button className="primary" onClick={()=>play('cpu')}><Play size={18} fill="currentColor"/>ゲーム開始</button>
        <small className="mm-note">{member?'対戦成績に勝敗と落とした球の数が残ります。':'このゲームの結果は保存されません。'}</small>
      </>}
      {t.error&&<p role="alert" className="error">{t.error}</p>}
      <div className="mode-guides">
        {setup&&<button className="link" onClick={menu}><ChevronLeft size={17}/>戻る</button>}
        <button className="link" disabled={t.busy} onClick={()=>play('lesson')}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
