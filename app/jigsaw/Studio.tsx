import {useCallback,useEffect,useState} from 'react'
import {BookImage,CheckCircle2,LoaderCircle,Sparkles} from 'lucide-react'
import {albumSize,playerLimit,totalLimit,type Album,type Design} from '../../lib/jigsaw/album'
import {styles,subjects} from '../../lib/jigsaw/art'
import {Modal} from '../Modal'
import {Options} from './Options'
import {AlbumView,SavedArt,type Preview} from './Album'
import {useAlbumRequest} from './useAlbum'
import {reveal} from './Artwork'
import type {Picture} from './usePicture'

type Props={
  tag:string,initial:'make'|'album',select:(item:Picture)=>void,removed:(id:string)=>void,close:()=>void
}
function reason(album:Album){
  if(!album.enabled)return '現在、絵の生成は休止中です。'+
    (album.pictures.length?'保存済みの絵は引き続き遊べます。':'最初の3枚や端末の絵で遊べます。')
  if(album.busy)return 'すでに絵を描いています。少し待ってからアルバムを確認してください。'
  if(album.pictures.length>=albumSize)return 'アルバムが満杯です。絵を1枚削除すると新しく作れます。'
  if(!album.left)return '今日の生成回数が上限に達しました。日本時間の午前0時にリセットされます。'
  return ''
}

export function Studio({tag,initial,select,removed,close}:Props){
  const [album,show]=useState<Album>()
  const [view,change]=useState(initial)
  const [art,save]=useState<Preview>()
  const [design,choose]=useState<Design>({subject:subjects[0].id,style:styles[0].id})
  const {waiting,error,request}=useAlbumRequest(tag)
  const reload=useCallback(()=>{
    show(undefined)
    void request(api=>api.list(),show)
  },[request])
  useEffect(()=>{void request(api=>api.list(),show)},[request])

  const blocked=album?reason(album):''
  const browse=view==='album'
  return <Modal title={art?'絵ができました':browse?'マイアルバム':'AIで絵を作る'} className="jigsaw-dialog jig-studio" close={close}>
    {art?<><div role="status" className="jig-saved" ref={reveal}><CheckCircle2 size={18}/>マイアルバムに保存しました</div>
      <SavedArt {...art} select={select}/></>:album?browse?
      <AlbumView tag={tag} pictures={album.pictures} blocked={blocked} select={select} removed={id=>{
        removed(id)
        show({...album,pictures:album.pictures.filter(item=>item.id!==id)})
      }}/>:<>
        <Options value={design} change={choose} disabled={waiting}/>
        <div className="jig-cap">
          <strong>{error?'再読み込みで残り回数を確認':waiting?'生成を依頼中':`今日はあと${album.left}回`}</strong>
          <span>1日1人{playerLimit}回・全員で{totalLimit}回まで</span>
        </div>
        <small>選んだ内容から作る指示だけをOpenAIに送ります。絵は自分専用のアルバムに保存されます（最大{albumSize}枚）。送信後は失敗しても1回に数えます。</small>
        {blocked&&<p role="status" className="jig-notice">{blocked}</p>}
        <button className="primary jig-make" disabled={waiting||!!error||!!blocked}
          onClick={()=>void request(api=>api.make(design),save,true)}>
          {waiting?<><LoaderCircle className="spin" size={18}/>絵を描いています…</>:<><Sparkles size={18}/>この内容で1枚作る</>}
        </button>
        {waiting&&<p className="jig-notice" role="status" ref={reveal}>1分ほどかかることがあります。閉じた場合は、作り直す前にマイアルバムを確認してください。</p>}
      </>:!error&&<p role="status">アルバムを確認しています…</p>}
    {error&&<p role="alert" ref={reveal} className="jig-notice">{error}</p>}
    {!waiting&&!art&&(error||blocked)&&<div className="jig-actions">
      <button className="link" onClick={reload}>再読み込み</button>
      {!browse&&<button className="link" onClick={()=>{change('album');reload()}}><BookImage size={16}/>マイアルバム</button>}
    </div>}
  </Modal>
}
