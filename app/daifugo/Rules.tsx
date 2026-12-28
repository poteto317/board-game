import {useRef,useState} from 'react'
import {BookOpen,Check,ChevronRight,RotateCcw,Search,SlidersHorizontal} from 'lucide-react'
import {catalog,categories,description,ids,matching,presetNames,presets,presetTitle,relation,ruleName,toggle,type Rule,type Rules} from '../../lib/daifugo/rules'
import {Modal} from '../Modal'
import {Cards} from './Cards'

export function RulePicker({rules,apply,disabled=false}:{rules:Rules;apply:(rules:Rules)=>void;disabled?:boolean}){
  const [opened,open]=useState(false)
  return <>
    <button className="df-picker" disabled={disabled} onClick={()=>open(true)}>
      <SlidersHorizontal size={21}/><b>ローカルルール</b>
      <span>{presetTitle(rules)}・{rules.length}件</span><ChevronRight size={18}/>
    </button>
    {opened&&<RuleBook rules={rules} apply={next=>{apply(next);open(false)}} close={()=>open(false)}/>}
  </>
}

export function RuleBook({rules,apply,close}:{rules:Rules;apply?:(rules:Rules)=>void;close:()=>void}){
  const [draft,set]=useState(rules)
  const [query,search]=useState('')
  const [category,choose]=useState('')
  const [only,filter]=useState(!apply)
  const [notice,tell]=useState('')
  const scroll=useRef<HTMLDivElement>(null)
  const found=matching(query).filter(id=>(!only||draft.includes(id))&&(!category||catalog[id].category===category))
  const chosen=presetTitle(draft)
  function reset(){
    search('');choose('');filter(false)
    if(scroll.current)scroll.current.scrollTop=0
  }
  function load(next:Rules){
    set(next)
    reset()
    tell(presetTitle(next)+'のルールを選択しました。')
  }
  function change(id:Rule){
    const next=toggle(draft,id,!draft.includes(id))
    const linked=ids.filter(k=>k!==id&&draft.includes(k)!==next.includes(k))
    tell(linked.length?'連動して変更　'+linked.map(k=>ruleName(k)+(next.includes(k)?' ON':' OFF')).join('、'):'')
    set(next)
  }
  return <Modal className="df-rules" title="ローカルルール" icon={<SlidersHorizontal size={22}/>} close={close}>
    <div className="df-rule-tools">
      {apply?<div className="df-options df-presets" aria-label="ルールのセット" role="group">
        {(Object.keys(presetNames) as (keyof typeof presets)[]).map(k=><button key={k} aria-pressed={chosen===presetNames[k]}
          onClick={()=>load(presets[k])}>{presetNames[k]}</button>)}
      </div>:<p>この卓のルールを表示しています。</p>}
      <div className="df-search">
        <label><Search size={18}/><input type="search" aria-label="ルールを検索" placeholder="名前や数字で検索" value={query}
          onChange={e=>{search(e.target.value);if(scroll.current)scroll.current.scrollTop=0}}/></label>
        <button aria-pressed={only} onClick={()=>{filter(!only);if(scroll.current)scroll.current.scrollTop=0}}>{only&&<Check size={15}/>}ONのみ</button>
      </div>
      <div className="df-category">
        <select aria-label="ルールの分類" value={category} onChange={e=>{choose(e.target.value);if(scroll.current)scroll.current.scrollTop=0}}>
          <option value="">すべての分類</option>
          {categories.map(c=><option key={c}>{c}</option>)}
        </select>
        <small>{found.length} / {ids.length}件</small>
        {apply&&<button className="link" onClick={()=>load(presets.party)}><RotateCcw size={15}/>初期設定</button>}
      </div>
      {notice&&<small role="status">{notice}</small>}
    </div>
    <div className="df-rule-list" ref={scroll}>
      {!found.length&&<div className="df-no-rules"><p>{only&&!draft.length?'すべてOFFです。基本の出し方だけで遊びます。':'該当するルールがありません。'}</p>
        <button className="link" onClick={reset}>すべて表示</button></div>}
      {categories.map(c=>{
        const keys=found.filter(id=>catalog[id].category===c)
        if(!keys.length)return null
        return <section key={c}><h3>{c}</h3>
          {keys.map(id=>{
            const active=draft.includes(id)
            const {title}=catalog[id],body=description(id),requires=relation(id)
            const info=<><span><b>{title}</b><small id={'df-description-'+id}>{body}</small>{apply&&requires&&<em>{requires}</em>}</span>
              <span className="df-switch" aria-hidden="true">{active?'ON':'OFF'}<i/></span></>
            return apply?<button key={id} className="df-rule" role="switch" aria-label={title} aria-checked={active} aria-describedby={'df-description-'+id}
              onClick={()=>change(id)}>{info}</button>:<div key={id} className="df-rule" data-on={active}>{info}</div>
          })}
        </section>
      })}
    </div>
    <div className="df-rule-end">
      <b>{chosen} <small>ON {draft.length}件</small></b>
      {apply?<><button className="link" onClick={close}>取消</button>
        <button className="primary" onClick={()=>apply(draft)}>適用する</button></>:
        <button className="primary" onClick={close}>戻る</button>}
    </div>
  </Modal>
}

export function Guide({rules,open}:{rules:Rules;open:()=>void}){
  return <div className="df-guide">
    <h3>最初に手札をなくそう</h3>
    <p>最初の人は好きな札を出せます。次の人は場と同じ枚数・同じ形で、より強い札を出します。</p>
    <div className="df-example"><Cards cards={[0,5,10]}/> … <Cards cards={[40,45,50]}/></div>
    <p>弱い順に 3・4・5・6・7・8・9・10・J・Q・K・A・2。ジョーカーを使うときは、通常は2よりも強くなります。</p>
    <h3>2枚には2枚で返す</h3>
    <div className="df-example"><Cards cards={[9,11]}/> → <Cards cards={[25,26]}/></div>
    <p>例えば5のペアには、9のペアを出せます。出したくないときはパス。最後に札を出した人以外が全員パスすると場が流れ、最後に出した人から新しい場を始めます。</p>
    <h3>階段と革命</h3>
    <div className="df-example"><Cards cards={[16,20,24]}/> ／ <Cards cards={[32,33,34,35]}/></div>
    <p>階段がONなら、同じマークの連番を3枚以上まとめて出せます。革命がONなら同じ数字4枚で数字の強さが逆転し、3が最強になります。場の表示で今の強さを確認しましょう。</p>
    <h3>上がりと次のゲーム</h3>
    <p>手札がなくなると、その人が選ぶ追加の操作は省きます。最後の札が反則になると下位から順位が決まります。次のゲームでは前回の順位で階級が決まり、交換がONなら札を選んで入れ替えます。</p>
    <button className="sub" onClick={open}><BookOpen size={18}/>ローカルルール・{rules.length}件がON</button>
  </div>
}
