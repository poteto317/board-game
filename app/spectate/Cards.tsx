import {left} from '../../lib/speed/match'
import {label} from '../../lib/daifugo/cards'
import {cutName} from '../../lib/daifugo/rules'
import {roundName,wind,type Seat} from '../../lib/mahjong/model'
import {tiles} from '../../lib/mahjong/tiles'
import {stages,variants,total} from '../../lib/poker/model'
import {Card,Mark} from '../daifugo/Cards'
import {Chip,CommunityCards,DrawBacks} from '../poker/Felt'
import {deltaText} from '../poker/Showdown'
import {Tile} from '../mahjong/Tile'
import {BackDesign,useArtId} from '../memory/Art'
import {MatchInfo,Seats,outcomeText,player,type View} from './MatchInfo'

function Row({cards}:{cards:(number|null)[]}){
  return <div className="watch-cards">
    {cards.map((card,i)=>{
      return card==null?<i key={i} aria-hidden="true"/>:<Card key={i} id={card}/>
    })}
  </div>
}

export function Memory({v}:{v:View<'memory'>}){
  const id=useArtId(),{board:b,outcome}=v
  return <>
    <MatchInfo title={outcome?outcomeText(outcome):player(b.turn)+'の手番'} detail={'残り '+b.remaining+'組'} over={!!outcome}/>
    <div className="watch-memory">
      <svg width="0" height="0" className="mm-defs"><BackDesign id={id}/></svg>
      {b.cards.map((c,i)=><div key={i} className={c==='taken'?'taken':''} aria-label={typeof c==='number'?label(c):undefined}>
        {c===null?<svg role="img" aria-label="伏せ札" viewBox="0 0 80 106"><use href={'#'+id}/></svg>:c==='taken'?null:<Card id={c}/>}
      </div>)}
    </div>
    <Seats turn={outcome?undefined:b.turn} items={b.scores.map((score,i)=><><b>{player(i)}</b><span>{score}組</span></>)}/>
  </>
}

export function Speed({v}:{v:View<'speed'>}){
  const {board:b,outcome}=v
  const title=outcome?outcomeText(outcome):b?b.stuck?'場札の切り替え待ち':'対戦中':'まもなくスタート'
  function side(i:0|1){
    if(!b)return null
    return <div className="watch-speed-side"><p><b>{player(i)}</b>　残り {left(b,i)}枚</p><Row cards={b.hands[i]}/></div>
  }
  return <>
    <MatchInfo title={title} over={!!outcome} detail={b?'公開札と場札':undefined}/>
    {b&&<div className="watch-speed">{side(1)}<Row cards={b.piles}/>{side(0)}</div>}
  </>
}

export function Poker({v}:{v:View<'poker'>}){
  const name=(i:number)=>player(i,v.people)
  const winners=v.delta?.flatMap((n,i)=>n>0?[name(i)]:[])
  const title=!winners?name(v.turn)+'の手番':winners.length?winners.join('・')+'の勝ち':'引き分け'
  return <>
    <MatchInfo title={title} detail={variants[v.variant]+' ・ '+stages[v.stage]} over={!!v.delta}/>
    <div className="watch-felt pk-felt">
      <div className="pk-total"><Chip/>{v.delta?'ベット合計':'ポット'} <strong>{total(v.paid).toLocaleString('ja-JP')}</strong>点</div>
      {v.variant==='holdem'?<CommunityCards board={v.board}/>:<div className="pk-draw-info">
        <DrawBacks/>手札は非公開です
      </div>}
    </div>
    <Seats turn={v.delta?undefined:v.turn} items={v.stack.map((stack,i)=><>
      <b>{name(i)}</b><strong>{stack.toLocaleString('ja-JP')}点</strong>
      <small>{v.delta?'収支 '+deltaText(v.delta[i]):v.folded[i]?'フォールド':'ベット '+v.paid[i]}</small>
    </>)}/>
  </>
}

export function Daifugo({v}:{v:View<'daifugo'>}){
  const name=(i:number)=>player(i,v.people)
  return <>
    <MatchInfo title={v.order?name(v.order[0])+'が大富豪':name(v.turn)+'の手番'} over={!!v.order}
      detail={v.strength.flags.join(' ・ ')||'通常順'}/>
    <div className="watch-felt df-felt">
      <small>弱　<b>{v.strength.label}</b>　強</small>
      {v.cards.length?<>
        <Row cards={v.cards}/>
        {v.cleared&&<p>{cutName(v.cleared.rule)} ・ 流れた札（{name(v.cleared.owner)}）</p>}
      </>:<>
        <svg className="watch-suits" viewBox="0 0 222 50" aria-hidden="true">
          {[0,1,2,3].map(card=><Mark key={card} card={card} x={24+58*card} y={25} scale={.84}/>)}
        </svg>
        <p>{v.order?'対戦終了':'次の札を待っています'}</p>
      </>}
    </div>
    <Seats turn={v.order?undefined:v.turn} items={v.seats.map(({status,count},i)=><>
      <b>{name(i)}</b><strong>{v.order?(v.order.indexOf(i)+1)+'位':count>0?count+'枚':status}</strong>
      {!v.order&&count>0&&status&&i!==v.turn&&<small>{status}</small>}
      {!v.order&&count>0&&<div className="watch-count" aria-hidden="true">
        {Array.from({length:count},(_,n)=><i key={n}/>)}
      </div>}
    </>)}/>
  </>
}

export function Mahjong({v}:{v:View<'mahjong'>}){
  const title=v.result?.quit!==undefined?player(v.result.quit,v.people)+'が投了':
    v.result?v.result.reason+(v.result.winner===undefined?'':' ・ '+player(v.result.winner,v.people)):
    v.responding?'鳴き・ロンの確認中':player(v.turn,v.people)+'の手番'
  return <>
    <MatchInfo title={title} detail={roundName(v.number)+'　'+v.honba+'本場'} over={v.done}/>
    <div className="watch-mahjong">
      <div className="watch-dora"><b>ドラ表示牌</b>{v.indicators.map((tile,i)=><Tile key={i} tile={tile}/>)}
        <span>残り {v.left}枚</span></div>
      {v.seats.map((s,i)=><section key={i} data-turn={!v.result&&!v.responding&&i===v.turn}>
        <h2><b>{wind(i as Seat,v.dealer)}</b>{player(i,v.people)}{!!s.riichi&&<small>立直</small>}
          <span>{v.points[i].toLocaleString('ja-JP')}点</span></h2>
        <div className="watch-river">{s.river.length?s.river.map((d,j)=>
          <Tile key={j} tile={d.tile} className={d.called?'called':d.riichi?'riichi':''}/>):<small>捨て牌なし</small>}</div>
        {s.melds.length>0&&<div className="watch-melds">{s.melds.map((m,k)=>
          <div key={k}>{tiles(m).map((tile,n)=><Tile key={n} tile={tile}/>)}</div>)}</div>}
      </section>)}
    </div>
  </>
}
