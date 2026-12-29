import type {RoomKind} from '../roomKinds.ts'
import type {GoSize} from '../go.ts'
import type {Player} from '../player/identity.ts'

export type Invitation={
  id:string
  status:'sent'|'received'|'playing'
  kind:RoomKind
  size?:GoSize
  expires:number
}
export type Contact={
  id:string
  player:Player
  status:'friend'|'incoming'|'outgoing'
  invite?:Invitation
}
export type FriendAction='accept'|'decline'|'withdraw'|'remove'
export type FriendCommand={op:'list'}|{op:'tagCandidates';code:string;table:string}|{op:'find'|'request';tag:string}|{op:FriendAction;id:string}
export type FriendRoomAction='openInvite'|'acceptInvite'|'declineInvite'|'cancelInvite'

export function normalizeTag(value:unknown){
  if(typeof value!=='string'||value.length>64)return ''
  const text=value.normalize('NFKC').replace(/\s/g,'').toUpperCase()
  const match=text.match(/^#?([0-9A-F]{5})[-−‐‑–ー]?([0-9A-F]{5})$/)
  return match?match[1]+match[2]:''
}

export function validId(id:unknown):id is string{
  return typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
}
