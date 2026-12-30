export const colors=['red','yellow','green','blue'] as const
export type Color=typeof colors[number]
export const colorNames:Record<Color,string>={red:'赤',yellow:'黄',green:'緑',blue:'青'}
export const colorSymbols:Record<Color,string>={red:'●',yellow:'▲',green:'◆',blue:'■'}
export type CardKind='0'|'1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'skip'|'reverse'|'draw2'|'wild'|'wild4'
export type Card={id:number;color:Color|null;kind:CardKind}
export const deckSize=108

const kindNames:Record<CardKind,string>={
  '0':'0','1':'1','2':'2','3':'3','4':'4','5':'5','6':'6','7':'7','8':'8','9':'9',
  skip:'スキップ',reverse:'リバース',draw2:'ドロー2',wild:'ワイルド',wild4:'ワイルドドロー4'
}
const kindOrder:Record<CardKind,number>={
  '0':0,'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,
  skip:10,reverse:11,draw2:12,wild:13,wild4:14
}

const table:readonly Card[]=Array.from({length:deckSize},(_,id)=>{
  if(id>=104)return {id,color:null,kind:'wild4'}
  if(id>=100)return {id,color:null,kind:'wild'}
  const color=colors[Math.floor(id/25)]
  const offset=id%25
  if(offset===0)return {id,color,kind:'0'}
  if(offset<=18)return {id,color,kind:String(Math.ceil(offset/2)) as CardKind}
  if(offset<=20)return {id,color,kind:'skip'}
  if(offset<=22)return {id,color,kind:'reverse'}
  return {id,color,kind:'draw2'}
})

export function isCardId(value:unknown):value is number{
  return typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<deckSize
}
export function isColor(value:unknown):value is Color{
  return typeof value==='string'&&(colors as readonly string[]).includes(value)
}
export function cardOf(id:number):Card{
  if(!isCardId(id))throw new RangeError('Invalid card id: '+id)
  return table[id]
}
export function isWild(id:number){
  const {kind}=cardOf(id)
  return kind==='wild'||kind==='wild4'
}
export function isNumberCard(id:number){
  const {kind}=cardOf(id)
  return kind.length===1&&kind>='0'&&kind<='9'
}
export function cardPoints(id:number):number{
  const {kind}=cardOf(id)
  if(kind==='wild'||kind==='wild4')return 50
  if(kind==='skip'||kind==='reverse'||kind==='draw2')return 20
  return Number(kind)
}
export function handPoints(hand:readonly number[]):number{
  let sum=0
  for(const id of hand)sum+=cardPoints(id)
  return sum
}
export function cardShort(id:number):string{
  const {kind}=cardOf(id)
  if(kind==='skip')return '⊘'
  if(kind==='reverse')return '⇄'
  if(kind==='draw2')return '+2'
  if(kind==='wild')return 'W'
  if(kind==='wild4')return '+4'
  return kind
}
export function cardLabel(id:number):string{
  const {color,kind}=cardOf(id)
  return color?colorNames[color]+'の'+kindNames[kind]:kindNames[kind]
}
export function sortHand(hand:readonly number[]):number[]{
  return [...hand].sort((a,b)=>{
    const ca=cardOf(a),cb=cardOf(b)
    const ga=ca.color?colors.indexOf(ca.color):4
    const gb=cb.color?colors.indexOf(cb.color):4
    return ga-gb||kindOrder[ca.kind]-kindOrder[cb.kind]||a-b
  })
}
