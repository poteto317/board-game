// How an existing UNO row or request is recognised. Both server bridges use it,
// so the public build refuses exactly what a disabled local run refuses.
export const isUnoKind=(kind:unknown):kind is 'uno'=>kind==='uno'

export function isUnoStateShape(state:unknown){
  return !!state&&typeof state==='object'&&('un' in state||(state as {game?:{kind?:unknown}}).game?.kind==='uno')
}

export const unoExclusionSql=" AND COALESCE(json_extract(state,'$.game.kind'),'')<>'uno' AND json_extract(state,'$.un') IS NULL"
