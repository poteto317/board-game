import {useState} from 'react'
import {BookImage,Check,ImagePlus,LogIn,Play,Puzzle,Sparkles,UserRound} from 'lucide-react'
import {Modal} from '../Modal'
import {chatGPTSignInPath} from '../../lib/player/paths'
import {Studio} from './Studio'
import {PuzzlePlay} from './Play'
import {Artwork,reveal} from './Artwork'
import {PictureImage} from './Piece'
import {usePicture,type Picture} from './usePicture'

const pictures:Picture[]=[
  {title:'ウミガメの散歩',src:'/jigsaw-reef.webp'},
  {title:'子猫の花屋さん',src:'/jigsaw-garden.webp'},
  {title:'さくらの海岸線',src:'/jigsaw-train.webp'}
]

export function JigsawCard({disabled,open}:{disabled:boolean,open:()=>void}){
  return <button type="button" disabled={disabled} aria-label="ジグソーパズル" className="game-card jigsaw" onClick={open}>
    <span className="jig-cover" aria-hidden="true">
      {pictures.map(p=><span key={p.title}><PictureImage src={p.src}/></span>)}
      <svg viewBox="0 0 120 84" preserveAspectRatio="none">
        <path d="M67 0V13 C67 19 54 9 54 22 S67 24 67 30 V48 H83 C89 48 79 35 93 35 S97 48 103 48 H120 M67 48 V60 C67 66 80 56 80 69 S67 72 67 78 V84 M67 48 H40 C34 48 44 61 31 61 S28 48 22 48 H0"/>
      </svg>
    </span>
    <span className="game-label">
      <span className="game-details"><strong>ジグソーパズル</strong>
        <span className="meta"><span><UserRound/>1人</span><i/><span><Puzzle/>9〜36ピース</span></span>
      </span>
      <span className="play"><Play fill="currentColor" size={21}/></span>
    </span>
  </button>
}

function AlbumLogin(){
  const [blocked,warn]=useState(false)
  const path=chatGPTSignInPath('/?account=1&jigsaw=1')
  const file=location.protocol==='file:'
  const label=<><LogIn size={16}/>ログインしてAIで絵を作る</>
  return <div className="jig-login">
    {window.Banbiyori?<button className="link" onClick={()=>{
      try{warn(!window.Banbiyori?.openJigsaw?.())}catch{warn(true)}
    }}>{label}</button>:<a href={file?'https://banbiyori.lankylyre128.chatgpt.site'+path:path}
      target={file?'_blank':'_top'} rel="noopener noreferrer">{label}</a>}
    {blocked&&<small role="alert">ブラウザでボードゲームを開き、ログインしてください。</small>}
  </div>
}

export function Jigsaw({close,tag}:{close:()=>void,tag?:string}){
  const {picture,personal,choose,input,read,busy,error,cancel,fromAlbum,removed}=usePicture(pictures[0])
  const [studio,show]=useState<'make'|'album'|null>(null)
  const [writing,write]=useState(false)
  const [side,size]=useState(3)
  const [playing,play]=useState(false)
  if(playing)return <PuzzlePlay picture={picture} side={side} back={()=>play(false)} close={close}/>
  return <Modal title="ジグソーパズル" className="jigsaw-dialog" close={close}>
    <h3>絵を選ぶ</h3>
    <div className="jig-gallery">
      {pictures.map(p=><button key={p.title} className="jig-art" aria-label={p.title} aria-pressed={picture===p} onClick={()=>choose(p)}>
        <PictureImage src={p.src}/>
        {picture===p&&<span><Check size={16} strokeWidth={3}/></span>}
        {p.title}
      </button>)}
    </div>
    {personal&&<button className="jig-personal" aria-pressed={picture===personal} onClick={()=>choose(personal)}>
      <PictureImage src={personal.src}/>{personal.title}{picture===personal&&<Check size={17}/>}
    </button>}
    <h3>ピース数</h3>
    <div className="jig-sizes">
      {[3,4,5,6].map(n=><button key={n} aria-label={n*n+'ピース'} aria-pressed={side===n} onClick={()=>size(n)}>
        {n*n}<small>ピース</small>
      </button>)}
    </div>
    <button className="primary jig-start" disabled={busy} onClick={()=>play(true)}><Play size={17} fill="currentColor"/>はじめる</button>
    {tag&&<div className="jig-online jig-steps">
      <button className="sub" onClick={()=>{cancel();show('make')}}><Sparkles size={17}/>AIで絵を作る</button>
      <button className="sub" onClick={()=>{cancel();show('album')}}><BookImage size={18}/>マイアルバム</button>
    </div>}
    <div className="jig-import" aria-busy={busy}>
      <h3>{tag?'端末の絵で遊ぶ':'自分の絵で遊ぶ'}</h3>
      <div className="jig-steps">
        <button className="sub" onClick={()=>{cancel();write(true)}}><Sparkles size={17}/>{tag?'自分のChatGPTを使う':'ChatGPTで絵を作る'}</button>
        <button className="sub" onClick={()=>input.current?.click()}><ImagePlus size={17}/>保存した絵を選ぶ</button>
      </div>
      <input ref={input} hidden type="file" accept="image/png,image/jpeg,image/webp"
        onClick={cancel} onChange={event=>void read(event.currentTarget)}/>
      <small>端末から選んだ絵は中央を正方形に切り取って表示します。サーバーには送らず、閉じると元のファイルだけが残ります。</small>
      {busy&&<div className="jig-notice" role="status">絵を読み込んでいます…</div>}
      {error&&<div ref={reveal} className="jig-notice" role="alert">{error}</div>}
    </div>
    {!tag&&<AlbumLogin/>}
    {studio&&tag&&<Studio tag={tag} initial={studio} close={()=>show(null)}
      select={item=>{fromAlbum(item);show(null)}} removed={removed}/>}
    {writing&&<Artwork close={()=>write(false)}/>}
  </Modal>
}
