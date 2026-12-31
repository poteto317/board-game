import type {Action} from './game.ts'
import type {RoomKind} from './roomKinds.ts'
import type {GoSize} from './go.ts'
import type {Level} from './cpu/level.ts'
import type {Format} from './mahjong/model.ts'

export type Row = {audience:string|null,audience_key:string|null,friendship:string|null,invitation:string|null,code:string,host:string,guest:string|null,state:string,revision:number,expires:number}
export type Command = { room?:string, round?:number, stamp?:string, decision?:unknown, access?:unknown, friendId?:string, inviteId?:string, op:string, code:string, token:string, kind:RoomKind, version:number, action:Action, size?:GoSize, edition?:number,
  mm?:number, bl?:number, bw?:number, un?:number, sp?:number, tg?:number, settings?:number, generation?:string, hk?:number, known?:string, summary?:boolean, pk?:number, variant?:unknown, df?:number, count?:number, rules?:unknown, move?:unknown, mj?:number, people?:number, level?:Level, format?:Format, key?:string, table?:string }
export const duration=24*60*60*1000
const messages={
  replaced:'別の画面で操作を開始しました。ホームから入り直してください。',
  notFriends:'フレンド登録が必要です。一覧を更新してください。',
  alreadyInvited:'招待か対戦がすでにあります。フレンド一覧を確認してください。',
  inviteGone:'招待が取り消されたか、有効期限が切れました。',
  noRematch:'この対局からは再戦できません。フレンド一覧を確認してください。',
  update:'このゲームに対応した最新版で開き直してください。',
  invalid:'入力内容を確認してください。',missing:'この部屋は見つからないか、有効期限が切れています。',
  full:'この部屋はすでに満員です。',denied:'この端末は対戦に参加していません。',
  turn:'相手の手番です。',illegal:'そこには置けません。',conflict:'盤面が更新されました。もう一度お試しください。',
  limited:'しばらく待ってからもう一度お試しください。', unavailable:'接続できません。少し待ってから再度お試しください。'
}
type Problem=keyof typeof messages
export const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
export const failure=(error:Problem,status=400)=>reply({error,message:messages[error]},status)
