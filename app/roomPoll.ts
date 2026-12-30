export type UnconfirmedUno={version:number;table:string;round:number;ply:number}

export function isUnconfirmedUnoResolved(
  u:UnconfirmedUno|null,
  next:{un?:unknown;table?:string;version?:number;round?:number;view?:unknown},
  locked:boolean
):boolean{
  if(!u||locked||!('un' in next)||typeof next.version!=='number'||typeof next.round!=='number')return false
  const ply=next.view&&typeof next.view==='object'&&'ply' in next.view&&typeof next.view.ply==='number'?next.view.ply:-1
  return next.table===u.table&&next.version>=u.version&&
    (next.round>u.round||(next.round===u.round&&ply>=u.ply))
}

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
    if('un' in snapshot||'df' in snapshot||'pk' in snapshot)return snapshot.view?.turn===snapshot.seat?2400:950
    return snapshot.view?.options?.length?2400:1250
  }
  return snapshot.paired&&snapshot.side===snapshot.game?.turn&&!snapshot.game?.outcome?3200:1450
}
