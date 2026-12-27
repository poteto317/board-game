import {inspectImage,maxBytes} from '../../lib/jigsaw/image.ts'

const failed='画像を開けませんでした。別の絵を選んでください。'

async function crop(blob:Blob,size:{width:number,height:number}){
  const url=URL.createObjectURL(blob)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    const w=img.naturalWidth,h=img.naturalHeight
    // Some JPEG files are rotated according to the camera orientation.
    if(!(w===size.width&&h===size.height||w===size.height&&h===size.width))throw Error()
    const square=Math.min(w,h)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=Math.min(1254,square)
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error()
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,(w-square)/2,(h-square)/2,square,square,0,0,canvas.width,canvas.height)
    const src=canvas.toDataURL('image/jpeg',0.94)
    if(!src.startsWith('data:image/jpeg;base64,'))throw Error()
    return src
  }finally{
    URL.revokeObjectURL(url)
  }
}

export async function readPicture(file:File){
  if(file.size>maxBytes)throw Error('12 MB以下の画像を選んでください。')
  const data=await file.arrayBuffer().catch(()=>{throw Error(failed)})
  const size=inspectImage(new Uint8Array(data))
  if(file.type&&file.type!==size.mime)throw Error('画像の形式が一致しません。別の絵を選んでください。')
  try{
    return await crop(new Blob([data],{type:size.mime}),size)
  }catch{
    throw Error(failed)
  }
}
