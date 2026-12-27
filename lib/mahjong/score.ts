import M from '@kobalab/majiang-core'
import {direction,firstTurn,indicators,remaining,relative,seats,type Hand,type Round,type Seat,type Win} from './model.ts'
import type {Tile} from './tiles.ts'

export const rule=M.rule({'最大同時和了数':1,'カンドラ後乗せ':false,'流し満貫あり':false,'延長戦方式':0})

// Keep the core library's hand representation at this boundary. In particular,
// after chi/pon the last meld, not a drawn tile, determines the swap restriction.
export function shape(h:Pick<Hand,'tiles'|'melds'|'draw'|'riichi'>){
  const hand=new M.Shoupai(h.tiles)
  hand._fulou=h.melds.slice()
  hand._lizhi=!!h.riichi
  if(h.draw)hand.zimo(h.draw)
  else if(h.tiles.length%3===2&&h.melds.length)hand._zimo=h.melds[h.melds.length-1]
  return hand
}

export function score(r:Round,seat:Seat,ron?:Tile):Win|null{
  const h=r.hands[seat],tile=ron??h.draw
  if(!tile)return null
  const hand=shape(h)
  const ura=h.riichi?indicators(r,true):[]
  const wind=relative(seat,r.dealer)
  const params=M.Util.hule_param({
    rule,zhuangfeng:Math.floor(r.number/4),menfeng:wind,
    lizhi:h.riichi,yifa:h.ippatsu,qianggang:!!ron&&!!r.pending?.added,
    lingshang:!ron&&r.rinshan,haidi:remaining(r)===0&&!r.rinshan?(ron?2:1):0,
    tianhu:!ron&&firstTurn(r,seat)?wind===0?1:2:0,
    baopai:indicators(r),fubaopai:ura.length?ura:null,
    changbang:r.honba,lizhibang:r.sticks
  })
  const result=M.Util.hule(hand,ron?ron+direction(r.turn,seat):null,params)
  if(!result?.hupai?.length)return null
  return {seat,from:ron?r.turn:undefined,tile,ura,points:result.defen,
    han:result.fanshu??0,fu:result.fu??0,yakuman:result.damanguan??0,
    yaku:result.hupai.map(y=>({name:y.name,han:y.fanshu})),
    delta:seats.map(s=>result.fenpei[relative(s,r.dealer)])}
}
