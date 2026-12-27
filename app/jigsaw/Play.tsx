import {useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,Eye,RotateCcw} from 'lucide-react'
import {createPuzzle,place,trayPage} from '../../lib/jigsaw/board'
import {Modal} from '../Modal'
import type {Picture} from './usePicture'
import {Piece,PictureImage} from './Piece'
import {useDrag} from './useDrag'

type Props={picture:Picture,side:number,back:()=>void,close:()=>void}
const instruction='ピースを運ぶか、ピースと置き場所を順に選ぼう'

export function PuzzlePlay({picture,side,back,close}:Props){
  const [game,update]=useState(()=>createPuzzle(side))
  const [sample,toggle]=useState(false)
  const [chosen,choose]=useState<number|null>(null)
  const [offset,turn]=useState(0)
  const [message,tell]=useState(instruction)
  const [exit,ask]=useState<'back'|'close'|null>(null)
  const {board,preview,release,handlers,isHolding}=useDrag(side,tryPlace)
  const {page,pages,count,visible}=trayPage(game,offset)
  const complete=count===0

  function tryPlace(piece:number,slot:number){
    const next=place(game,piece,slot)
    if(next===game){
      choose(piece)
      tell(slot<0?'盤の中に置いてみよう':'ここは違うみたい。別の場所に置いてみよう')
      return
    }
    update(next)
    choose(null)
    tell('ぴったり！ 次のピースを選ぼう')
  }

  function leave(to:'back'|'close'){
    if(release())return
    if(complete)(to==='back'?back:close)()
    else ask(to)
  }

  function changePage(index:number){
    release()
    turn(index)
    choose(null)
    tell(instruction)
  }
  function restart(){
    update(createPuzzle(side))
    toggle(false)
    changePage(0)
  }

  const action=<button className="icon" aria-label="絵を選び直す" onClick={()=>leave('back')}><ArrowLeft size={20}/></button>
  return <Modal className="jigsaw-dialog jig-playing" title={picture.title} action={action} close={()=>leave('close')}>
    {complete?<div className="jig-finished">
      <PictureImage src={picture.src} alt={picture.title}/>
      <h3 role="status">完成！</h3>
      <div className="row">
        <button className="sub" onClick={back}>絵を選ぶ</button>
        <button className="primary" onClick={restart}><RotateCcw size={17}/>もう一度遊ぶ</button>
      </div>
    </div>:<>
      <div className="jig-progress">
        <b>{game.placed.length} / {game.order.length}</b>
        <progress value={game.placed.length} max={game.order.length} aria-label="完成度"/>
        <button aria-pressed={sample} onClick={()=>toggle(!sample)}><Eye size={17}/>見本</button>
      </div>
      <div className="jig-table">
        <div className="jig-mat" ref={board} style={{gridTemplateColumns:'repeat('+side+', 1fr)'}}>
          <PictureImage className={sample?'shown':''} src={picture.src}/>
          {Array.from({length:side*side},(_,id)=>{
            const placed=game.placed.includes(id)
            return <button key={id} data-slot={id} disabled={placed} data-hover={preview?.target===id}
              aria-label={(Math.floor(id/side)+1)+'行'+(id%side+1)+'列'+(placed?' 配置済み':'')}
              onClick={()=>{if(!isHolding()&&chosen!==null)tryPlace(chosen,id)}}>
              <Piece id={id} side={side} src={placed?picture.src:undefined}/>
            </button>
          })}
        </div>
        <div className="jig-tools">
          <div className="jig-info"><b>残り {count} ピース</b>
            {pages>1&&<div className="jig-pages">
              <button aria-label="前のピース" disabled={!page} onClick={()=>changePage(page-1)}><ChevronLeft size={19}/></button>
              {page+1} / {pages}
              <button aria-label="次のピース" disabled={page===pages-1} onClick={()=>changePage(page+1)}><ChevronRight size={19}/></button>
            </div>}
          </div>
          <div className="jig-tray">
            {visible.map(id=><button key={id}
              data-piece={id} aria-label={'ピース '+(game.order.indexOf(id)+1)}
              aria-pressed={(preview?.id??chosen)===id}
              {...handlers(id,()=>{
                const next=chosen===id?null:id
                choose(next)
                tell(next===null?instruction:'光っているピースを置く場所を選ぼう')
              })}>
              <Piece id={id} side={side} src={picture.src}/>
            </button>)}
          </div>
          <div className="jig-message" role="status">{message}</div>
        </div>
      </div>
      {preview&&<div className="jig-drag" style={{width:preview.width,left:preview.x,top:preview.y}}>
        <Piece id={preview.id} side={side} src={picture.src}/>
      </div>}
    </>}
    {exit&&<Modal title="パズルを終えますか？" close={()=>ask(null)}>
      <p>ここまでに置いたピースは保存されません。</p>
      <div className="row">
        <button className="sub" onClick={()=>ask(null)}>続ける</button>
        <button className="primary" onClick={exit==='back'?back:close}>{exit==='back'?'絵を選ぶ':'パズルを終える'}</button>
      </div>
    </Modal>}
  </Modal>
}
