import {useEffect,useState} from 'react'
import {ArrowLeft,ArrowRight,Download,LoaderCircle,Play,Trash2} from 'lucide-react'
import {styles,subjects} from '../../lib/jigsaw/art'
import {albumSize,type Entry} from '../../lib/jigsaw/album'
import {Modal} from '../Modal'
import {PictureImage} from './Piece'
import {useAlbumRequest} from './useAlbum'
import type {Picture} from './usePicture'

export type Preview={entry:Entry,src:string}
type Pick={select:(item:Picture)=>void}

export function SavedArt({entry,src,select}:Preview&Pick){
  const title=subjects.find(s=>s.id===entry.subject)?.name??'AIの絵'
  const style=styles.find(s=>s.id===entry.style)?.name
  return <>
    <figure className="jig-print">
      <PictureImage src={src} alt={title}/>
      <figcaption>{title}　{style}</figcaption>
    </figure>
    <div className="jig-steps">
      <button className="primary" onClick={()=>select({title,src,albumId:entry.id})}><Play size={17}/>この絵で遊ぶ</button>
      <a className="sub" href={src} download={'jigsaw-'+entry.id+'.jpg'}><Download size={17}/>端末に保存</a>
    </div>
  </>
}

type DeleteProps={id:string,tag:string,cancel:()=>void,removed:()=>void}
function DeleteArt({id,tag,cancel,removed}:DeleteProps){
  const {waiting,error,request}=useAlbumRequest(tag)
  return <Modal title="アルバムから削除しますか？" close={()=>{if(!waiting)cancel()}}>
    <p>この絵は元に戻せません。今日の生成回数は戻りません。</p>
    {error&&<p className="jig-notice" role="alert">{error}</p>}
    <div className="jig-steps">
      <button className="sub" disabled={waiting} onClick={cancel}>やめる</button>
      <button className="primary" disabled={waiting} onClick={()=>void request(api=>api.remove(id),removed)}>削除する</button>
    </div>
  </Modal>
}

type CardProps=Pick&{entry:Entry,tag:string,removed:()=>void}
function AlbumCard({entry,tag,select,removed}:CardProps){
  const {waiting,error,request}=useAlbumRequest(tag)
  const [src,show]=useState('')
  const [deleting,ask]=useState(false)
  useEffect(()=>{void request(api=>api.open(entry.id),show)},[entry.id,request])
  return <>
    {src?<SavedArt entry={entry} src={src} select={select}/>:waiting&&<p role="status"><LoaderCircle className="spin" size={18}/>絵を開いています…</p>}
    {error&&<p className="jig-notice" role="alert">{error}</p>}
    <button className="link jig-trash" disabled={waiting} onClick={()=>ask(true)}><Trash2 size={15}/>絵を削除</button>
    {deleting&&<DeleteArt tag={tag} id={entry.id} cancel={()=>ask(false)} removed={removed}/>}
  </>
}

type Props=Pick&{tag:string,pictures:Entry[],blocked:string,removed:(id:string)=>void}
export function AlbumView({tag,pictures,blocked,select,removed}:Props){
  const [chosen,turn]=useState(0)
  const index=Math.min(chosen,pictures.length-1),current=pictures[index]
  if(!current)return <p className="jig-empty">まだ絵がありません。{blocked||'「AIで絵を作る」から最初の1枚を作れます。'}</p>
  return <>
    <div className="jig-browse">
      <button className="icon" aria-label="前の絵" disabled={index===0} onClick={()=>turn(index-1)}><ArrowLeft/></button>
      <div aria-live="polite"><strong>{index+1} / {pictures.length} 枚</strong>
        <small>{new Date(current.created).toLocaleDateString('ja-JP')} ・ 保存上限 {albumSize}枚</small></div>
      <button className="icon" aria-label="次の絵" disabled={index===pictures.length-1} onClick={()=>turn(index+1)}><ArrowRight/></button>
    </div>
    <AlbumCard key={current.id} tag={tag} entry={current} select={select} removed={()=>removed(current.id)}/>
  </>
}
