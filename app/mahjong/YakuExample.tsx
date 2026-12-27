import {useState} from 'react'
import {ArrowRight,Lightbulb} from 'lucide-react'
import type {VisibleHand} from '../../lib/mahjong/view'
import {meldName,name,nextDora,tiles} from '../../lib/mahjong/tiles'
import type {Yaku} from '../../lib/mahjong/yaku'
import {Faces,Tile} from './Tile'
import {Melds} from './Felt'

export function HandReference({hand}:{hand:VisibleHand}){
  return <section className="yk-hand" aria-label="あなたの手牌">
    <h3>あなたの手牌</h3>
    <div>
      <div className="yk-own">
        {hand.tiles.map((t,i)=><Tile tile={t} key={i}/>)}
        {hand.draw&&<Tile tile={hand.draw} className="yk-draw"/>}
      </div>
      <Melds melds={hand.melds}/>
    </div>
  </section>
}

export function Basics(){
  return <div className="yk-content">
    <h3>3枚の組を4つ ＋ 同じ牌のペア</h3>
    <div className="yk-basic-hand yk-board">
      {['m234','p567','s789','z777','p22'].map((s,i)=>
        <div key={s}><Faces items={tiles(s)}/><small>{i<3?'連番':i===3?'同じ3枚':'ペア'}</small></div>)}
    </div>
    <p>同じ種類で数字が続く3枚か、同じ牌3枚で1組。上の例は「中」が3枚あるので、役牌という役がつきます。</p>
    <p>形を完成させて、役が1つ以上あれば上がれます。七対子と国士無双は特別な形です。</p>
    <h3>絵で覚える4種類の牌</h3>
    <div className="yk-suits">
      {[['m123','萬子（マンズ）','漢数字と「萬」'],['p123','筒子（ピンズ）','丸の数'],['s123','索子（ソーズ）','竹の数。1は鳥'],['z1234','字牌（ジハイ）','方角を示す風牌'],['z567','字牌（ジハイ）','白・發・中の三元牌']].map(([s,label,desc])=>
        <div key={s}><Faces items={tiles(s)}/><div><b>{label}</b><small>{desc}</small></div></div>)}
    </div>
    <h3>よく出てくる言葉</h3>
    <p><b>鳴く</b>　人の捨て牌を使って組を作ること。左の人から連番を作るのがチー、同じ牌を3枚にするのがポンです。</p>
    <p><b>カン</b>　同じ4枚を1組にする宣言です。1枚多く使うので、代わりに1枚引きます。</p>
    <p><b>門前（メンゼン）</b>　鳴かずに揃えること。自分の4枚で行う暗槓は門前のままです。</p>
    <p><b>ツモ・ロン</b>　自分で引いて上がるのがツモ。誰かが捨てた牌で上がるのがロン。ロンで上がっても門前は保てます。</p>
    <p><b>翻（ハン）</b>　役の価値の単位です。役がいくつかつけば翻を足します。役満は特別に高い役です。</p>
  </div>
}

export function Dora(){
  return <div className="yk-content">
    <h3>ドラは点数を増やすボーナス</h3>
    <p>1枚につき1翻を加えます。役が必要なので、ドラだけでは上がれません。</p>
    <div className="yk-dora yk-board">
      {['m3','p9','z4','z7'].map(t=><div key={t}>
        <Tile tile={t}/><ArrowRight size={17}/><Tile tile={nextDora(t)}/>
      </div>)}
    </div>
    <p><b>表示牌 → ドラ</b>　卓の表示牌の次がドラです。数字は9の次が1。風牌は東→南→西→北→東、三元牌は白→發→中→白の順で回ります。</p>
    <div className="yk-red"><Faces items={tiles('m0p0s0')}/><b>赤ドラ</b></div>
    <p>赤い五は各種類に1枚。普通の五と同じように使えます。表示牌で五もドラになれば、赤い五1枚で計2翻です。</p>
    <p><b>裏ドラ</b>　リーチして上がった人だけが使えます。上がった後に開く裏の表示牌も、同じ順で次の牌をドラとして数えます。</p>
    <p><b>数え役満</b>　この卓では、役とドラを合わせて13翻以上になると役満と同じ点数です。</p>
  </div>
}

export const value=(han:Yaku['han'])=>typeof han==='number'?han+'翻':han
export const status=(y:Yaku)=>!y.open?'門前限定':y.open===y.han?'鳴きOK':'鳴くと'+value(y.open)

function ExamplesOfDragons(){
  return <div className="yk-dragons">
    {['白（ハク）','發（ハツ）','中（チュン）'].map((label,i)=>
      <div key={label}><Faces items={Array(3).fill('z'+(5+i))}/><small>{label}</small></div>)}
  </div>
}

function groupName(g:Yaku['example']['groups'][number],special:boolean){
  if(g.meld)return meldName(g.meld)
  if(special)return g.items[0][0]==='z'?'字牌':'1・9'
  if(g.items.length===2)return 'ペア'
  return g.items[0]===g.items[1]?'同じ3枚':'連番'
}

export function YakuExample({y,hand}:{y:Yaku;hand?:VisibleHand}){
  const [before,showBefore]=useState(false)
  const {method,groups,scene}=y.example
  const win=groups.find(g=>g.win>=0)!
  const initial=method==='配牌'
  return <div className="yk-content">
    <div className="yk-value">
      <span>{y.reading}</span>
      <b>{value(y.han)}</b><b>{status(y)}</b>
    </div>
    <h3>{y.rule}</h3>
    <section className="yk-board" aria-label="役の見本">
      <div className="yk-switch">
        <b>牌の見本</b>
        {!initial&&<div role="group" aria-label="見本を切り替え">
          <button aria-pressed={!before} onClick={()=>showBefore(false)}>完成形</button>
          <button aria-pressed={before} onClick={()=>showBefore(true)}>あと1枚</button>
        </div>}
      </div>
      <div className="yk-groups">
        {groups.map((g,i)=><div key={i} className={g.focus?'yk-focus':''}>
          <div>{g.items.map((t,index)=>{
            const last=!initial&&index===g.win
            if(last&&before)return <span key={index} className="yk-gap" aria-label="あと1枚">?</span>
            return <span key={index} className={last?'yk-win':''}><Tile tile={t}/></span>
          })}</div>
          <small>{g.focus&&'★ '}{groupName(g,y.name.startsWith('国士無双'))}</small>
        </div>)}
      </div>
      <div className="yk-key">
        <span>★ 注目する組</span>
        <strong>{initial?'最初の配牌':(before?'？':'▼')+' '+method+'の例　'+name(win.items[win.win])}</strong>
      </div>
    </section>
    <p className="yk-scene">{scene}</p>
    {hand&&<HandReference hand={hand}/>}
    <div className="yk-note">
      <b><Lightbulb size={17}/>覚えるコツ</b>
      {y.name==='役牌'&&<ExamplesOfDragons/>}
      <p>{y.tip}</p>
    </div>
  </div>
}
