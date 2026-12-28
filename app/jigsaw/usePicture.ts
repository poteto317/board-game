import {useEffect,useRef,useState} from 'react'
import {readPicture} from './readPicture'

export type Picture={title:string,src:string,albumId?:string}

export function usePicture(initial:Picture){
  const [picture,select]=useState(initial)
  const [personal,save]=useState<Picture|null>(null)
  const [busy,loading]=useState(false)
  const [error,warn]=useState('')
  const request=useRef(0)
  const input=useRef<HTMLInputElement>(null)

  useEffect(()=>()=>{request.current++},[])
  function cancel(){
    request.current++
    loading(false)
    warn('')
  }
  function choose(next:Picture){
    cancel()
    select(next)
  }
  function fromAlbum(item:Picture){
    choose(item)
    save(item)
  }
  function removed(id:string){
    if(personal?.albumId!==id)return
    if(picture===personal)choose(initial)
    save(null)
  }
  async function read(field:HTMLInputElement){
    const file=field.files?.[0]
    field.value=''
    cancel()
    if(!file)return
    const pending=request.current
    loading(true)
    try{
      const src=await readPicture(file)
      if(request.current!==pending)return
      const result={src,title:'保存した絵'}
      save(result)
      select(result)
    }catch(err){
      if(request.current===pending)warn(err instanceof Error?err.message:'画像を開けませんでした。')
    }finally{
      if(request.current===pending)loading(false)
    }
  }
  return {picture,choose,personal,busy,error,input,read,cancel,fromAlbum,removed}
}
