import {useState} from 'react'
import {Bot,ChevronLeft,Globe,GraduationCap,LoaderCircle,LogIn,Play,Trophy,UsersRound,Zap} from 'lucide-react'
import {defaults} from '../../lib/tag/catalog'
import {Modal} from '../Modal'
import {LevelPicker} from '../Solo'
import {usePlayer} from '../usePlayer'
import type {useTable} from '../useTable'
import {Arena,type GameSound} from './Arena'
import {TagArt,TrapArt} from './Art'
import {Characters,Courses,Duration} from './Fields'
import {local,type Engine,type Setup} from './local'

export type TagPanel='tag'|'tag-cpu'|'tag-learn'
type Props={t:ReturnType<typeof useTable>;initial:TagPanel;close:()=>void;blocked:boolean;sound:GameSound}

function Guide(){
  return <div className="tg-guide">
    <TagArt/>
    <p><Trophy/><span><b>最後に鬼だった人が負け</b>赤い「鬼」がついたら相手にタッチ。鬼が交代します。新しい鬼は1秒間動けず、交代から1.2秒間はタッチできません。前の鬼とは一度離れましょう。</span></p>
    <p><Zap/><span><b>曲がる前に指を離して減速</b>左スティックかマップをドラッグして移動。ダッシュは押している間だけ。疲れたら歩いて回復できます。PCでは矢印かWASDと、Shiftかスペースを使います。</span></p>
    <div className="tg-hazards"><span><TrapArt kind="pit"/>落とし穴<b>1.4秒</b></span>
      <span><TrapArt kind="web"/>クモの巣<b>0.9秒</b></span></div>
    <p>罠にかかると、動くこともタッチもできません。星が消えたらそのまま抜け出せます。</p>
  </div>
}

export function Tag({t,initial,close,blocked,sound}:Props){
  const [setup,configure]=useState(initial==='tag-cpu')
  const [guide,learn]=useState(initial==='tag-learn')
  const [config,set]=useState<Setup>({actor:'fox',players:4,level:'normal',options:defaults})
  const [engine,play]=useState<Engine|null>(null)
  const [round,count]=useState(0)
  const player=usePlayer()
  const again=()=>{count(n=>n+1);play(local(config))}
  if(engine)return <Arena key={round} engine={engine} blocked={blocked} sound={sound}
    again={again} menu={()=>play(null)} close={close}/>
  if(guide)return <Modal className="tg-help" title="鬼ごっこの遊び方" close={()=>learn(false)}>
    <Guide/>
    <div className="tg-actions"><button className="link" onClick={()=>learn(false)}><ChevronLeft size={17}/>戻る</button>
      <button className="primary" onClick={()=>{learn(false);configure(true)}}><Bot/>CPUと対戦</button></div>
  </Modal>
  if(setup)return <Modal className="tg-setup" title="鬼ごっこ" close={close}>
    <div className="tg-fields">
      <Characters actor={config.actor} choose={actor=>set({...config,actor})}/>
      <Courses options={config.options} change={options=>set({...config,options})}/>
      <div className="tg-settings">
        <section><h3>参加人数</h3>
          <div className="tg-tabs" role="group" aria-label="人数">
            {[2,3,4].map(players=><button key={players} aria-pressed={config.players===players}
              onClick={()=>set({...config,players})}>{players}人</button>)}
          </div>
        </section>
        <Duration options={config.options} change={options=>set({...config,options})}/>
      </div>
      <div className="solo-setup"><h3>CPUの強さ</h3><LevelPicker level={config.level} choose={level=>set({...config,level})}/></div>
      {!player&&<small>ゲストの試合は記録に残りません。</small>}
    </div>
    <div className="tg-actions">
      <button className="link" onClick={()=>configure(false)}><ChevronLeft size={17}/>戻る</button>
      <button className="primary" onClick={again}><Play fill="currentColor" size={18}/>試合開始</button>
    </div>
  </Modal>
  return <Modal className="tg-choose" title="鬼ごっこ" close={close}>
    <div className="modes tag">
      <TagArt/>
      <p>タッチで鬼を交代。時間切れに鬼だった人が負け！</p>
      <div className="mode-list">
        <button className="cpu-entry" disabled={t.busy} onClick={()=>configure(true)}><Bot/><span>
          <b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small>
        </span></button>
        <button className="mode-friend" disabled={t.busy} onClick={()=>t.show('tg-friend')}><UsersRound/><span>
          <b>フレンドを招待</b><small>番号なしで2〜4人{!player&&'・ログインが必要'}</small>
        </span></button>
        <button className="mode online tg-new" disabled={t.busy} onClick={t.createTag}>{t.busy?<LoaderCircle className="spin"/>:<Globe/>}<span>
          <b>部屋をつくる</b><small>番号、リンク、QRコードで集まる</small>
        </span></button>
        <button className="mode online" disabled={t.busy} onClick={()=>t.show('join')}><LogIn/><span>
          <b>部屋に参加</b><small>届いた6桁の部屋番号を入力</small>
        </span></button>
      </div>
      {t.error&&<p className="error" role="alert">{t.error}</p>}
      <button className="link" onClick={()=>learn(true)}><GraduationCap size={20}/>チュートリアル</button>
    </div>
  </Modal>
}
