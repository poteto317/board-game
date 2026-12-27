import {usePlayer} from '../usePlayer'
import {useState} from 'react'
import {BookOpen,House,History,RotateCcw,Trophy} from 'lucide-react'
import {rankSeats} from '../../lib/mahjong/match'
import {wind} from '../../lib/mahjong/model'
import type {View} from '../../lib/mahjong/view'
import {findResultArticle} from '../../lib/mahjong/yaku'
import {YakuDetail,type Article} from './YakuGuide'
import {Faces} from './Tile'
import {Melds} from './Felt'
import type {MahjongProps} from './Setup'

export function Tally({v,names}:{v:View;names:string[]}){
  const [article,show]=useState<Article>()
  const end=v.result
  if(!end)return null
  const w=end.win
  const sum=end.delta.reduce((a,b)=>a+b,0)
  return <><div className="mj-tally">
    <h2>{w?names[w.seat]+'の'+end.reason:end.quit!==undefined?names[end.quit]+'が投了':end.reason}</h2>
    {w&&<>
      <div className="mj-show-win"><Faces items={v.shown?.[w.seat]??[]}/><Melds melds={v.hands[w.seat].melds}/></div>
      <div className="mj-yaku">{w.yaku.map((y,i)=>{
        const entry=findResultArticle(y.name)
        const label=y.name+' '+(typeof y.han==='number'?y.han+'翻':y.han==='**'?'ダブル役満':'役満')
        return entry?<button key={i} onClick={()=>show(entry)} aria-label={label+'の解説'}>
          {label}<BookOpen size={15}/></button>:<span key={i}>{label}</span>
      })}</div>
      <p>{w.yakuman?(w.yakuman===1?'役満':w.yakuman+'倍役満'):(w.fu?w.fu+'符 ':'')+w.han+'翻'}　
        <b>{w.points.toLocaleString('ja-JP')}点</b>{v.honba?' ＋本場 '+v.honba*300+'点':''}{sum?' ＋供託 '+sum+'点':''}</p>
      <div className="mj-waits">ドラ表示<Faces items={v.indicators}/>{w.ura.length>0&&<>裏ドラ表示<Faces items={w.ura}/></>}</div>
    </>}
    {!w&&sum>0&&<p>残った供託 {sum.toLocaleString('ja-JP')}点は首位の{names[rankSeats(v.points,end.quit)[0]]}へ</p>}
    {end.tenpai&&<p>{end.tenpai.length?'テンパイ　'+end.tenpai.map(s=>names[s]).join('、'):'全員ノーテン'}</p>}
    <ol>{rankSeats(v.points,end.quit).map((s,i)=><li key={s} className={s===v.seat?'mine':''}>
      <b>{i+1}位</b><span>{wind(s,v.dealer)}　{names[s]}</span>
      <strong>{v.points[s].toLocaleString('ja-JP')}</strong>
      <small className={end.delta[s]>0?'plus':end.delta[s]<0?'minus':''}>{end.delta[s]>0?'+':''}{end.delta[s]}</small>
    </li>)}</ol>
  </div>
    {article&&<YakuDetail article={article} close={()=>show(undefined)}/>}
  </>
}

export function Finish({v,t,names}:{v:View;names:string[]}&MahjongProps){
  const player=usePlayer()
  const {session,live}=t.mj
  const done=session?.match.done||!!live?.record
  const voted=live?.votes.includes(live.seat)
  const locked=t.busy||voted||!live&&done&&t.mj.saveFailed
  return <section className="mj-finish">
    <Tally v={v} names={names}/>
    {done&&<p>{!player?'ゲストの成績と牌譜は保存されません。':session?.mode==='coach'||session?.mode==='practice'?'練習として記録します。':'1位が勝ち、同点首位は引き分けです。'}</p>}
    <div className="mj-actions">
      <button className="primary" disabled={locked} onClick={()=>live?t.submitMahjong(done?'rematch':'next'):t.mj.next(done?'again':'next')}>
        <RotateCcw size={18}/>{voted?'全員の同意待ち '+live!.votes.length+'/'+live!.people:done?'もう一度遊ぶ':'次の局へ'}
      </button>
      {done&&<button className="sub" disabled={t.busy} onClick={()=>t.show('mj-results')}><History size={18}/>牌譜と分析</button>}
      {done&&player&&<button className="sub" disabled={t.busy} onClick={()=>t.show('results')}><Trophy size={17}/>対戦成績</button>}
      <button className="link" disabled={t.busy} onClick={()=>done?t.home():t.show('mj-leave')}><House size={18}/>ホームへ</button>
    </div>
  </section>
}
