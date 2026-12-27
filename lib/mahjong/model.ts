import {sorted,wall, winds,type Tile} from './tiles.ts'

export const seats=[0,1,2,3] as const
export type Seat=typeof seats[number]
export const seatAt=(n:number)=>(n+4)%4 as Seat
export const relative=(seat:Seat,base:Seat)=>seatAt(seat-base)
export const direction=(from:Seat,to:Seat)=>'_+=-'[relative(from,to)]
export const formats={single:'一局戦',east:'東風戦',south:'半荘'}
export type Format=keyof typeof formats
export type Discard={tile:Tile;drawn?:boolean;riichi?:boolean;called?:boolean}
export type Hand={
  tiles:Tile[];draw?:Tile;melds:string[];river:Discard[]
  riichi:0|1|2;ippatsu:boolean;blocked:boolean
}
export type Start={
  wall:Tile[];dealer:Seat;number:number;honba:number;sticks:number;points:number[]
}
export type Win={
  seat:Seat;from?:Seat;tile:Tile;yaku:{name:string;han:number|string}[]
  points:number;delta:number[];han:number;fu:number;yakuman:number;ura:Tile[]
}
export type Result={
  reason:string;delta:number[];win?:Win;tenpai?:Seat[];quit?:Seat
}
export type Pending={
  tile:Tile;added?:string;riichi?:1|2
  answers:(string|null)[]
}
export type Round=Start&{
  cursor:number;kans:number;rinshan:boolean
  last?:{seat:Seat;type:string;tile?:Tile;meld?:string}
  hands:Hand[];turn:Seat;pending?:Pending;result?:Result
}
export const remaining=(r:Round)=>122-r.cursor-r.kans
export const roundName=(number:number)=>winds[Math.floor(number/4)]+(number%4+1)+'局'
export const wind=(seat:Seat,dealer:Seat)=>winds[relative(seat,dealer)]
export const indicators=(r:Round,ura=false)=>Array.from({length:r.kans+1},(_,i)=>r.wall[(ura?131:130)-i*2])
export const firstStart=(pile=wall()):Start=>({wall:pile,number:0,dealer:0,honba:0,sticks:0,points:seats.map(()=>25000)})
export const firstTurn=(r:{hands:Pick<Hand,'river'|'melds'>[]},seat:Seat)=>
  r.hands[seat].river.length===0&&r.hands.every(h=>h.melds.length===0)

export function deal(start:Start):Round{
  const hands=seats.map((seat):Hand=>{
    const offset=relative(seat,start.dealer)*13
    return {tiles:sorted(start.wall.slice(offset,offset+13)),melds:[],river:[],riichi:0,ippatsu:false,blocked:false}
  })
  hands[start.dealer].draw=start.wall[52]
  return {...start,points:start.points.slice(),cursor:53,kans:0,rinshan:false,hands,turn:start.dealer}
}
