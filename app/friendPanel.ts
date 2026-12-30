import {roomTitles,type RoomKind} from '../lib/roomKinds.ts'
import {unoFriendInviteMap} from '../lib/uno/clientBridge.ts'
import type {Table} from './useFriends'

const invites:Partial<Record<NonNullable<Table['panel']>,RoomKind>>={
  ...unoFriendInviteMap,'bw-friend':'bowling','bl-friend':'billiards','mm-friend':'memory','sp-friend':'speed','tg-friend':'tag','hk-friend':'hockey','pk-friend':'poker','df-friend':'daifugo','mj-friend':'mahjong'
}

// The dialog, its game picker and the friend poller share one route.
export function friendPanel({panel,selected,goSize}:Pick<Table,'panel'|'selected'|'goSize'>){
  const kind=panel==='chooseFriend'?selected:panel?invites[panel]:undefined
  const open=panel==='friends'||panel==='notifications'||!!kind
  const label=kind?(roomTitles[kind]??'')+(kind==='go'?' '+goSize+'路':''):''
  return {open,kind,label}
}
