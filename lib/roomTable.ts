import {ongoing} from './friends/store.ts'
import {duration,type Row} from './roomHttp.ts'

// The same six-digit code can be reused after expiration. A room-specific ID
// plus a compare-and-swap revision binds each write to this exact game.
export async function commitTable(db:D1Database,row:Row,r:{participants:{id:string}[];table:string},now:number,privateReplay=false){
  return commitRoom(db,row,r,r.participants[1]?.id??null,now,privateReplay)
}

export async function commitRoom(db:D1Database,row:Row,r:{table:string},guest:string|null,now:number,privateReplay=false){
  const guard=privateReplay?` AND EXISTS (SELECT 1 FROM friendships WHERE id=? AND accepted=1)
    AND NOT EXISTS (SELECT 1 FROM rooms WHERE friendship=? AND code<>? AND expires>? AND ${ongoing})`:''
  return db.prepare(`UPDATE rooms SET guest=?,state=?,revision=revision+1,expires=?
    WHERE code=? AND host=? AND revision=? AND expires>? AND json_extract(state,'$.table')=?`+guard+' RETURNING *')
    .bind(guest,JSON.stringify(r),now+duration,
      row.code,row.host,row.revision,now,r.table,
      ...privateReplay?[row.friendship,row.friendship,row.code,now]:[]).first<Row>()
}
