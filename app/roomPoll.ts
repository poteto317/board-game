import {unoPollInterval} from '../lib/uno/clientBridge.ts'

export function pollDelayFor(
  snapshot:{
    paired?:boolean;side?:number;tick?:boolean
    game?:{turn?:number;outcome?:unknown}
    seat?:number;view?:{turn?:number;options?:readonly unknown[]}
  }|null,
  failures:number,
  tableRoom=false
):number{
  if(failures)return Math.min(10000,failures*1800)
  if(!snapshot)return 1450
  if('hk' in snapshot||'sp' in snapshot)return 950
  if('table' in snapshot){
    if(snapshot.tick)return 450
    if(tableRoom)return 750
    const unoDelay=unoPollInterval(snapshot)
    if(unoDelay!==null)return unoDelay
    if('df' in snapshot||'pk' in snapshot)return snapshot.view?.turn===snapshot.seat?2400:950
    return snapshot.view?.options?.length?2400:1250
  }
  return snapshot.paired&&snapshot.side===snapshot.game?.turn&&!snapshot.game?.outcome?3200:1450
}
