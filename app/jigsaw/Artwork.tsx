import {useRef,useState} from 'react'
import {Copy,ExternalLink} from 'lucide-react'
import {promptFor,styles,subjects} from '../../lib/jigsaw/art'
import {Modal} from '../Modal'

export function reveal(el:HTMLElement|null){
  el?.scrollIntoView({block:'nearest'})
}

export function Artwork({close}:{close:()=>void}){
  const [subject,pick]=useState<string>(subjects[0].id)
  const [style,paint]=useState<string>(styles[0].id)
  const [copied,report]=useState<'ready'|'manual'|'copied'>('ready')
  const [unavailable,warn]=useState(false)
  const version=useRef(0)
  const prompt=promptFor(subject,style)

  function reset(){
    version.current++
    report('ready')
  }
  async function copy(){
    const pending=++version.current
    try{
      await navigator.clipboard.writeText(prompt)
      if(version.current===pending)report('copied')
    }catch{
      if(version.current===pending)report('manual')
    }
  }

  return <Modal className="jigsaw-dialog jig-writer" title="ChatGPTで絵を作る" close={close}>
    <h3>お題</h3>
    <div className="jig-options">
      {subjects.map(item=><button key={item.id} aria-pressed={subject===item.id} onClick={()=>{reset();pick(item.id)}}>{item.name}</button>)}
    </div>
    <h3>画風</h3>
    <div className="jig-options">
      {styles.map(item=><button key={item.id} aria-pressed={style===item.id} onClick={()=>{reset();paint(item.id)}}>{item.name}</button>)}
    </div>
    <ol>
      <li>指示をコピーし、自分のChatGPTに貼り付けて送信します。</li>
      <li>できた絵を端末に保存します。</li>
      <li>ここに戻り、絵の選択画面で「保存した絵を選ぶ」を押します。</li>
    </ol>
    <small>画像生成には自分のChatGPTの利用枠を使います。ゲームから自動送信はしません。</small>
    <div className="jig-steps">
      <button className="primary" onClick={copy}><Copy size={16}/>指示をコピー</button>
      <a className="sub" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" onClick={event=>{
        if(!window.Banbiyori)return
        event.preventDefault()
        warn(!window.Banbiyori.openChatGPT?.())
      }}>ChatGPTを開く<ExternalLink size={16}/></a>
    </div>
    {copied==='copied'&&<div ref={reveal} className="jig-notice" role="status">コピーしました。ChatGPTに貼り付けてください。</div>}
    {copied==='manual'&&<label ref={reveal} className="jig-notice">下の指示を選択してコピーしてください。
      <textarea readOnly rows={5} value={prompt} onFocus={e=>e.currentTarget.select()}/>
    </label>}
    {unavailable&&<div ref={reveal} className="jig-notice" role="alert">ChatGPTのアプリかブラウザを開いてください。</div>}
  </Modal>
}
