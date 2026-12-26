export type Player={name:string;tag:string}
export type Entry={key:string;value:string|null;revision:number}
export type Identity={tag:string;profile:Player|null}
export const profileHeader='X-Banbiyori-Player'

// The tag distinguishes players with identical nicknames. It is public,
// never an access token or a selector for another player's records.
export function nameFor(input:unknown){
  if(typeof input!=='string'||input.length>60)return ''
  const name=input.normalize('NFKC').trim().replace(/ +/g,' ')
  if(!/^[\p{L}\p{N}][\p{L}\p{N} ・_-]*$/u.test(name)||[...name].length>12)return ''
  if(/^(あなた|相手|ゲスト|管理者|公式|CPU|admin|guest|support|盤日和)$/i.test(name.replace(/[ ・_-]/g,'')))return ''
  return name
}
export function isPlayer(p:unknown):p is Player{
  const item=p as Player
  return !!item&&!!item.name&&nameFor(item.name)===item.name&&typeof item.tag==='string'&&/^[A-F0-9]{10}$/.test(item.tag)
}
export const nameHelp='1〜12文字。日本語・英数字などで、先頭は文字か数字にしてください。ゲストやCPUなどの名前は使えません。'
export const tagText=(tag:string)=>'#'+tag.slice(0,5)+'-'+tag.slice(5)
