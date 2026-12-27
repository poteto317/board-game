import {useId} from 'react'
import {piecePath} from '../../lib/jigsaw/board'

export function PictureImage({src,alt='',className}:{src:string,alt?:string,className?:string}){
  // The standalone HTML and Android build share one local source with SVG and have no Next.js image server.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} className={className} alt={alt} draggable={false} decoding="async"/>
}

export function Piece({side,id,src}:{side:number,id:number,src?:string}){
  const clip='cut'+useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const d=piecePath(side,id)
  return <svg aria-hidden="true" viewBox="-24 -24 148 148" className="jig-cut">
    {src&&<>
      <defs><clipPath id={clip}><path d={d}/></clipPath></defs>
      <image href={src} width={side*100} height={side*100} x={-100*(id%side)} y={-100*Math.floor(id/side)} clipPath={'url(#'+clip+')'}/>
    </>}
    <path className="jig-line" d={d} fill="none" vectorEffect="non-scaling-stroke"/>
  </svg>
}
