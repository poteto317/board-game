import {cardLabel,cardOf,cardShort,colorNames,colorSymbols,type Color} from '../../lib/uno/cards'

export function ColorDot({color,label=false}:{color:Color;label?:boolean}){
  return <span className={'uno-dot uno-'+color} aria-label={label?colorNames[color]:undefined}>
    <span aria-hidden="true">{colorSymbols[color]}</span>
    {label&&<b>{colorNames[color]}</b>}
  </span>
}

export function UnoFace({id,large=false}:{id:number;large?:boolean}){
  const card=cardOf(id)
  const text=cardShort(id)
  const wild=!card.color
  return <span className={'uno-face '+(card.color?'uno-'+card.color:'uno-wild')+(large?' large':'')}
    aria-label={cardLabel(id)}>
    <span className="uno-corner top" aria-hidden="true">{card.color?colorSymbols[card.color]:'★'}</span>
    <span className="uno-oval" aria-hidden="true">
      {wild?<span className="uno-pie">
        <i className="r"/><i className="y"/><i className="g"/><i className="b"/>
        <b>{text}</b>
      </span>:<b className="uno-rank">{text}</b>}
    </span>
    <span className="uno-corner bottom" aria-hidden="true">{card.color?colorSymbols[card.color]:'★'}</span>
  </span>
}

export function UnoBack({count}:{count?:number}){
  return <span className="uno-back" aria-hidden="true">
    <span className="uno-back-oval"><b>{count!==undefined?count:'UNO'}</b></span>
  </span>
}
