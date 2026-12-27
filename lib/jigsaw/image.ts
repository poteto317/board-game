export const maxBytes=12*1024*1024
const invalid='この画像は読み込めません。PNG・JPEG・WebPの静止画を選んでください。'
const animated='動く画像は使えません。静止画を選んでください。'
type Size={width:number,height:number}

function check(ok:unknown,message=invalid):asserts ok{
  if(!ok)throw new Error(message)
}
function tag(bytes:Uint8Array,n:number){
  return String.fromCharCode(bytes[n],bytes[n+1],bytes[n+2],bytes[n+3])
}

function png(b:Uint8Array,v:DataView):Size{
  check(v.getUint32(4)===0x0d0a1a0a&&v.getUint32(8)===13&&tag(b,12)==='IHDR')
  let data=false
  for(let pos=33;pos+12<=b.length;){
    const size=v.getUint32(pos),name=tag(b,pos+4)
    pos+=size+12
    check(pos<=b.length&&name!=='IHDR')
    check(!['acTL','fcTL','fdAT'].includes(name),animated)
    if(name==='IDAT')data=true
    if(name==='IEND'){
      check(size===0&&data&&pos===b.length)
      return {width:v.getUint32(16),height:v.getUint32(20)}
    }
  }
  throw new Error(invalid)
}

function jpeg(b:Uint8Array,v:DataView):Size{
  check(v.getUint16(b.length-2)===0xffd9)
  let frame:Size|undefined
  for(let pos=2;pos+4<=b.length;){
    check(b[pos]===255)
    while(b[pos]===255)pos++
    const marker=b[pos++]
    check(pos+2<=b.length)
    const len=v.getUint16(pos)
    check(len>=2&&pos+len<=b.length-2)
    if(marker===0xc0||marker===0xc1||marker===0xc2){
      check(!frame&&len>=11)
      frame={width:v.getUint16(pos+5),height:v.getUint16(pos+3)}
    }else if(marker===0xda){
      check(frame&&len>=8)
      return frame
    }else check(marker<0xc0||marker>0xcf||[0xc4,0xc8,0xcc].includes(marker))
    pos+=len
  }
  throw new Error(invalid)
}

function webp(b:Uint8Array,v:DataView):Size{
  check(v.getUint32(4,true)+8===b.length&&tag(b,8)==='WEBP')
  let canvas:Size|undefined,frame:Size|undefined
  let pos=12
  while(pos+8<=b.length){
    const name=tag(b,pos),len=v.getUint32(pos+4,true)
    const start=pos+8
    pos=start+len+(len%2)
    check(pos<=b.length)
    check(name!=='ANIM'&&name!=='ANMF',animated)
    if(name==='VP8X'){
      check(start===20&&len===10)
      check(!(b[start]&2),animated)
      const dimension=(p:number)=>1+v.getUint16(p,true)+65536*b[p+2]
      canvas={width:dimension(start+4),height:dimension(start+7)}
    }else if(name==='VP8L'){
      check(!frame&&len>=5&&b[start]===0x2f)
      const bits=v.getUint32(start+1,true)
      frame={width:1+(bits&0x3fff),height:1+((bits>>>14)&0x3fff)}
    }else if(name==='VP8 '){
      check(!frame&&len>=10&&v.getUint16(start+3)===0x9d01&&b[start+5]===42)
      frame={width:v.getUint16(start+6,true)&0x3fff,height:v.getUint16(start+8,true)&0x3fff}
    }
  }
  check(frame&&pos===b.length)
  if(canvas)check(frame.width===canvas.width&&frame.height===canvas.height)
  return frame
}

// Only parse the container before allocating a decoder. The browser still
// has to decode the image and confirm its dimensions before it can be used.
export function inspectImage(bytes:Uint8Array){
  check(bytes.length<=maxBytes,'12 MB以下の画像を選んでください。')
  check(bytes.length>=12)
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  let size:Size,mime:string
  if(v.getUint32(0)===0x89504e47){
    size=png(bytes,v)
    mime='image/png'
  }else if(v.getUint16(0)===0xffd8){
    size=jpeg(bytes,v)
    mime='image/jpeg'
  }else if(tag(bytes,0)==='RIFF'){
    size=webp(bytes,v)
    mime='image/webp'
  }else throw new Error(invalid)
  const {width,height}=size
  check(width>=64&&height>=64&&width<=6144&&height<=6144&&width*height<=4096*4096,
    '縦・横が64〜6144px、合計16777216画素以下の画像を選んでください。')
  return {width,height,mime}
}
