import {useMemo,useState} from 'react'
import {ArrowDown,BookOpen,ChevronRight,Compass,Shield,TriangleAlert} from 'lucide-react'
import {actionNames} from '../../lib/mahjong/actions'
import {handGuide,type Guide,type Plan} from '../../lib/mahjong/handGuide'
import {roleKey,type Cut} from '../../lib/mahjong/handRoutes'
import {handStock,type Stock} from '../../lib/mahjong/handShapes'
import {meldName,name,normal,tiles} from '../../lib/mahjong/tiles'
import type {View} from '../../lib/mahjong/view'
import type {Yaku} from '../../lib/mahjong/yaku'
import {Modal} from '../Modal'
import {Faces,Tile} from './Tile'
import {YakuDetail} from './YakuGuide'

export type GuideControl={open:()=>void;shown:boolean;close:()=>void}
export type Mark={index:number;title:string}
type Props={v:View;mark:(m:Mark)=>void;close:()=>void}
type Learn=(article:Yaku)=>void

function SuggestedCut({cut,why,mark,declare}:{cut:Cut;why?:string;mark:()=>void;declare?:boolean}){
  const t=cut.option.tile!
  return <div className="hg-action">
    <div className="hg-cut"><Tile tile={t}/></div>
    <div className="hg-lead">
      <small>{declare?'この牌でリーチ':'まず切る牌'}</small>
      <h3>{name(t)}<span>{cut.option.drawn?'右端のツモ牌':'手牌の'+(cut.index+1)+'枚目'}</span></h3>
    </div>
    <button className="hg-mark-btn" onClick={mark}><ArrowDown size={15}/>卓で印をつける</button>
    {why&&<p>{why}</p>}
  </div>
}

function Strip({stock,cut,plan}:{stock:Stock;cut?:Cut;plan?:Plan}){
  return <div className="hg-strip" role="group" aria-label="今の手牌">
    {stock.rack.map((tile,i)=>{
      const point=cut?.index===i
      const later=!point&&plan?.spare.includes(i)
      return <span key={i} className={point?'hg-point':later?'hg-later':''}>
        {point&&<b aria-label="切る候補">▼</b>}
        <Tile tile={tile}/>
      </span>
    })}
  </div>
}

function Needed({plan:a,stock}:{plan:Plan;stock:Stock}){
  const waits=a.missing.length===1
  const distinct=[...new Set(a.missing)]
  return <section className="hg-needs">
    <div className="hg-line"><h3>{waits?'あと1枚で完成':'この例で集める牌'}</h3>
      {!waits&&<strong>あと{a.missing.length}枚</strong>}
    </div>
    <div className="hg-items">
      {distinct.map(t=>{
        const n=a.missing.filter(p=>p===t).length
        return <div className="hg-add" key={t}><Tile tile={t}/><span>{name(t)}<b>×{n}</b></span></div>
      })}
      {!!a.other.length&&<div className="hg-other"><span>この役のほかの待ち</span><Faces items={a.other}/></div>}
    </div>
    {waits&&<p className="hg-method">
      {a.blocked?'フリテンのためロンはできません。自分で引けば上がれます。':
        a.ron&&a.tsumo?'自分で引くとツモ、相手が切るとロンで上がれます。':
        a.tsumo?'この役で上がるには、自分で引きます（ツモ）。':'この例は、相手が切った牌で上がるロンです。'}
    </p>}
    {waits&&<p className="hg-note">
      見えていない{name(normal(a.final))}は最大{stock.unseen.get(normal(a.final))!.length}枚。山にあるとは限りません。
    </p>}
  </section>
}

function Example({v,plan:a}:{v:View;plan:Plan}){
  return <section className="hg-example">
    <div className="hg-line"><h3>完成例</h3>
      <span className="hg-key">手元の牌 <i>＋</i>集める牌</span>
    </div>
    <div className="hg-groups">
      {a.groups.map((group,i)=><div key={i} className={'hg-group'+(group.length>4?' hg-long':'')}>
        {group.map((p,j)=><span key={j} className={p.index===undefined?'hg-new':''}>
          <Tile tile={p.tile}/>{p.index===undefined&&<i aria-label="集める牌">＋</i>}
        </span>)}
      </div>)}
      {v.own.melds.map((m,i)=><div className="hg-group hg-fixed" key={m+i}>
        <Faces items={tiles(m)}/><small>{meldName(m)}</small>
      </div>)}
    </div>
    {a.missing.length>1&&<div className="hg-final">
      <Tile tile={a.final}/><p>この例では、最後に{name(a.final)}を{a.tsumo?'自分で引いてツモ':'相手が切ったときにロン'}。
        {a.blocked&&'この形ではフリテンになります。'}集める順番や、山に残っている牌は分かりません。</p>
    </div>}
  </section>
}

function Progress({v,stock,guide,plan,learn,mark}:{
  v:View;stock:Stock;guide:Guide;plan?:Plan;learn:Learn;mark:Props['mark']
}){
  const cut=plan?.cut??guide.fallback?.cut
  const later=plan?.spare.filter(i=>i!==cut?.index)??[]
  const title=plan?.label??'切る候補'
  return <>
    {v.noYaku&&<p className="hg-alert">形はそろっていますが、役がありません。ドラだけでは上がれません。</p>}
    {guide.guard&&<div className="hg-guard"><Shield size={17}/>
      {guide.guard.cut&&<Tile tile={guide.guard.cut.option.tile!}/>}<p>{guide.guard.reason}</p></div>}
    {plan&&<button className="hg-more" onClick={()=>learn(plan.article)} aria-label={plan.label+'の詳細を開く'}>
      <BookOpen size={17}/><span>{plan.article.rule}</span><ChevronRight size={17}/></button>}
    <section className="hg-now">
      {cut?<SuggestedCut cut={cut} why={plan?.why} declare={!!plan?.declare}
        mark={()=>mark({title,index:cut.index})}/>:<h3>今の手牌 <span>手番待ち</span></h3>}
      <Strip stock={stock} cut={cut} plan={plan}/>
      {later.length>0&&<div className="hg-swap"><span>この例で今後入れ替える牌</span><Faces items={later.map(i=>stock.rack[i])}/></div>}
    </section>
    {plan&&<>
      <p className="hg-reason">{plan.reason}</p>
      <Needed plan={plan} stock={stock}/>
      <Example v={v} plan={plan}/>
    </>}
    {guide.fallback&&<>
      <p className="hg-reason">{guide.fallback.reason}</p>
      {!!guide.fallback.improve.length&&<div className="hg-swap">形の参考になる牌<Faces items={guide.fallback.improve}/></div>}
    </>}
  </>
}

function Decision({guide:{win,calls},learn}:{guide:Guide;learn:Learn}){
  if(win)return <>
    <div className="hg-win">
      <Tile tile={win.option.tile!}/>
      <div><h3>{actionNames[win.option.type]}で上がれます</h3><p>{win.reason}</p></div>
    </div>
    {win.yaku.map(r=><button className="hg-more" key={roleKey(r)} onClick={()=>learn(r.article)}>
      <BookOpen size={17}/><span>{r.label}　{r.article.reading}</span><ChevronRight size={17}/></button>)}
  </>
  const offer=calls?.find(c=>c.option.tile)?.option.tile
  return <>
    <h3 className="hg-offer">{offer&&<Tile tile={offer}/>}相手の牌を使う？</h3>
    {calls?.map(c=><section className={'hg-call'+(c.recommended?' hg-best':'')} key={c.option.key}>
      <div className="hg-line"><h3>{actionNames[c.option.type]}</h3>{c.recommended&&<strong>おすすめ</strong>}</div>
      {c.option.meld&&<div className="hg-offer">
        <span>手牌から</span><Faces items={c.use}/><span>→</span><Faces items={tiles(c.option.meld)}/>
      </div>}
      <p>{c.reason}</p>
    </section>)}
    <p className="hg-note">鳴くかどうかを卓で選んだ後に、新しい手牌でもう一度確認できます。</p>
  </>
}

export function GuideUnavailable({notice,close}:{notice?:string;close:()=>void}){
  return <Modal title="手牌ガイド" close={close} className="hg-panel">
    <div className="hg-content"><div role="status" className="hg-alert">
      <TriangleAlert size={18}/>{notice??'局面が変わりました。卓で今の状態を確認してください。'}
    </div></div>
  </Modal>
}

export function HandGuide({v,close,mark}:Props){
  const guide=useMemo(()=>handGuide(v),[v])
  const stock=useMemo(()=>handStock(v),[v])
  const [selected,select]=useState(0)
  const [article,learn]=useState<Yaku>()
  const plan=guide.routes[selected]
  return <>
    <Modal title="手牌ガイド" className="hg-panel" icon={<Compass size={23}/>} close={close}>
      <div className="hg-content">
        {guide.win||guide.calls?<Decision guide={guide} learn={learn}/>:<>
          {plan&&<>
            <div className="hg-line hg-intro"><h3>狙える役</h3>{guide.routes.length>1&&<span>役を選んで比較</span>}</div>
            <div className="hg-choices" role="group" aria-label="狙える役">
              {guide.routes.map((r,i)=><button key={roleKey(r)} onClick={e=>{
                const content=e.currentTarget.closest('.hg-content')
                if(content)content.scrollTop=0
                select(i)
              }} aria-pressed={selected===i}>
                <b>{r.label}</b><small>{r.article.reading}</small>
              </button>)}
            </div>
          </>}
          <Progress v={v} plan={plan} stock={stock} guide={guide} learn={learn} mark={mark}/>
        </>}
        <button className="sub hg-back" onClick={close}>対局に戻る</button>
      </div>
    </Modal>
    {article&&<YakuDetail article={article} hand={v.own} close={()=>learn(undefined)} exit={close}/>}
  </>
}
