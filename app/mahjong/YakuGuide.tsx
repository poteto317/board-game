import {useState} from 'react'
import {ArrowLeft,BookOpen,ChevronRight,Search,X} from 'lucide-react'
import {filterYaku,filters,type Filter,type Yaku} from '../../lib/mahjong/yaku'
import {Modal} from '../Modal'
import {Faces} from './Tile'
import {Basics,Dora,HandReference,status,value,YakuExample} from './YakuExample'
import type {VisibleHand} from '../../lib/mahjong/view'

export type Article=Yaku|'基本の形'|'ドラ'
type GuideProps={close:()=>void;hand?:VisibleHand;notice?:string;inGame?:boolean}

export function YakuDetail({article,close,hand,notice,exit}:{article:Article;exit?:()=>void}&GuideProps){
  const title=typeof article==='string'?article:article.name
  return <Modal title={title} className="yk-detail" close={close}
    action={exit&&<button className="yk-exit" onClick={exit}>対局へ戻る</button>}>
    {notice&&<p className="mj-warning" role="status">{notice}</p>}
    {article==='基本の形'?<Basics/>:article==='ドラ'?<Dora/>:<YakuExample y={article} hand={hand}/>}
    {typeof article==='string'&&hand&&<HandReference hand={hand}/>}
    <button className="link yk-return" onClick={close}><ArrowLeft size={17}/>{exit?'役一覧に戻る':'戻る'}</button>
  </Modal>
}

function Entry({y,select}:{y:Yaku;select:()=>void}){
  const group=y.example.groups.find(g=>g.focus)!
  return <button className="yk-card" onClick={select}>
    <Faces items={group.items}/>
    <span>
      <span className="yk-name"><b>{y.name}</b><small>{y.reading}</small></span>
      <span className="yk-rule">{y.rule}</span>
      <small className={y.open?'':'yk-closed'}><b>{value(y.han)}</b> ・ {status(y)}</small>
    </span>
    <ChevronRight size={17}/>
  </button>
}

export function YakuGuide({close,hand,notice,inGame}:GuideProps){
  const [article,show]=useState<Article>()
  const [filter,choose]=useState<Filter>('all')
  const [query,search]=useState('')
  const items=filterYaku(query,filter)
  const ranks=[...new Set(items.map(y=>y.han))]
  return <>
    <Modal title="役一覧" icon={<BookOpen size={21}/>} className="yk-index" close={close}
      action={<div className="yk-tools">
        <button onClick={()=>show('基本の形')}>基本の形</button>
        <button onClick={()=>show('ドラ')}>ドラ</button>
      </div>}>
      <div className="yk-search">
        <Search size={18}/>
        <input type="search" placeholder="役名・読み方で検索" aria-label="役名・読み方で検索"
          value={query} onChange={e=>search(e.target.value)}/>
        {query&&<button aria-label="検索をクリア" onClick={()=>search('')}><X size={18}/></button>}
      </div>
      <div className="yk-filters" role="group" aria-label="役の絞り込み">
        {(Object.keys(filters) as Filter[]).map(f=><button key={f} aria-pressed={filter===f}
          onClick={()=>choose(f)}>{filters[f]}</button>)}
      </div>
      <div className="yk-list" key={filter+':'+query}>
        {!items.length&&<div className="yk-empty" role="status">
          <p>当てはまる役がありません。</p>
          <button className="link" onClick={()=>{search('');choose('all')}}>絞り込みを解除</button>
        </div>}
        {ranks.map((han,i)=><section key={han}>
          <h3>{value(han)}{i===0&&<small aria-live="polite">全{items.length}件</small>}</h3>
          <div>{items.filter(y=>y.han===han).map(y=>
            <Entry key={y.name} y={y} select={()=>show(y)}/>)}</div>
        </section>)}
      </div>
    </Modal>
    {article&&<YakuDetail article={article} hand={hand} notice={notice} close={()=>show(undefined)} exit={inGame?close:undefined}/>}
  </>
}
