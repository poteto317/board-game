import {liveOffers,ongoingSql} from './active.ts'
import {isPlayer,type Player} from '../player/identity.ts'
import type {Contact,Invitation} from './types.ts'

type Row={
  id:string; name:string; tag:string; sender:string; accepted:number
  invitation:string|null; paired:number; inviter:string|null; kind:Invitation['kind']
  size:Invitation['size']|null; expires:number
}

// Only a member sees the relationship, and only the other person's public
// name and tag cross the network. Room codes are never used as invitations.
export async function contacts(db:D1Database,tag:string,now:number){
  const rows=await db.prepare(`
    SELECT f.id, f.sender, f.accepted, p.name, p.tag, r.invitation, r.expires,
      r.guest IS NOT NULL AS paired, json_extract(r.state,'$.hostPlayer.tag') AS inviter,
      json_extract(r.state,'$.game.kind') AS kind, json_extract(r.state,'$.game.go.n') AS size
    FROM friendships f JOIN players p ON p.tag=CASE WHEN f.a=? THEN f.b ELSE f.a END
    LEFT JOIN rooms r ON r.friendship=f.id AND r.expires>? AND ${ongoingSql()}
    WHERE f.a=? OR f.b=?
    ORDER BY r.expires DESC,f.created DESC,f.id
  `).bind(tag,now,tag,tag).all<Row>()
  const result=new Map<string,Contact>()
  for(const row of rows.results){
    if(result.has(row.id))continue
    const player={tag:row.tag,name:row.name}
    if(!isPlayer(player))continue
    const item:Contact={id:row.id,player,status:row.accepted?'friend':row.sender===tag?'outgoing':'incoming'}
    if(row.accepted&&row.invitation)item.invite={
      id:row.invitation,kind:row.kind,size:row.size??undefined,expires:row.expires,
      status:row.paired?'playing':row.inviter===tag?'sent':'received',
    }
    result.set(row.id,item)
  }
  if(result.size){
    const offers=await db.prepare(`SELECT json_extract(o.value,'$.friend') AS friend,
      json_extract(o.value,'$.id') AS id,json_extract(o.value,'$.accepted') AS accepted,
      json_extract(o.value,'$.to.tag') AS recipient,
      json_extract(o.value,'$.expires') AS deadline,r.expires
      FROM ${liveOffers} AND
      (json_extract(o.value,'$.to.tag')=? OR json_extract(r.state,'$.members[0].profile.tag')=?)`)
      .bind(now,now,now,tag,tag).all<{friend:string;id:string;accepted:number;recipient:string;deadline:number;expires:number}>()
    for(const offer of offers.results){
      const item=result.get(offer.friend)
      if(item?.status==='friend')item.invite={id:offer.id,kind:'tag',expires:offer.accepted?offer.expires:offer.deadline,
        status:offer.accepted?'playing':tag===offer.recipient?'received':'sent'}
    }
  }
  return [...result.values()]
}

export async function friend(db:D1Database,id:string,tag:string):Promise<Player|null>{
  const target=await db.prepare(`
    SELECT p.name, p.tag FROM friendships f
    JOIN players p ON p.tag=CASE WHEN f.a=? THEN f.b ELSE f.a END
    WHERE f.id=? AND f.accepted=1 AND (f.a=? OR f.b=?)
  `).bind(tag,id,tag,tag).first<Player>()
  return isPlayer(target)?target:null
}

// Limit exact-number lookups and new requests separately. The timestamped
// rows share the expiry/cleanup of the existing room counters.
export async function withinLimit(db:D1Database,tag:string,op:string,limit:number){
  const now=Date.now()
  const key=['friend',op,tag,Math.floor(now/60000)].join('/')
  const row=await db.prepare('INSERT INTO usage (key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count')
    .bind(key,now+120000).first<{count:number}>()
  if(row?.count===1)await db.prepare('DELETE FROM usage WHERE expires<=?').bind(now).run()
  return !!row&&row.count<=limit
}

export async function addRequest(db:D1Database,tag:string,target:string){
  const [a,b]=[tag,target].sort()
  const result=await db.prepare(`
    INSERT OR IGNORE INTO friendships (id,a,b,sender,accepted,created)
    SELECT ?,?,?,?,0,?
    WHERE (SELECT count(*) FROM friendships WHERE sender=? AND accepted=0)<50
      AND (SELECT count(*) FROM friendships WHERE (a=? OR b=?) AND sender<>? AND accepted=0)<100
  `).bind(crypto.randomUUID(),a,b,tag,Date.now(),tag,target,target,target).run()
  return result.meta.changes===1
}

export async function changeRelation(db:D1Database,tag:string,id:string,op:string){
  const member='id=? AND (a=? OR b=?)'
  if(op==='remove'){
    // Cancel outstanding invitations in the same D1 transaction. A match
    // that already started remains playable by its original players.
    const where=member+' AND accepted=1'
    const pending=`SELECT o.key FROM json_each(rooms.state,'$.offers') o
      WHERE json_extract(o.value,'$.friend')=? AND json_extract(o.value,'$.accepted')=0`
    const result=await db.batch([
      db.prepare(`UPDATE rooms SET state=json_remove(state,'$.offers['||(${pending})||']'),revision=revision+1,
          friendship=CASE WHEN json_array_length(state,'$.offers')=1 THEN 'tag-no-offers' ELSE 'tag' END
        WHERE friendship='tag' AND EXISTS (${pending}) AND EXISTS (SELECT 1 FROM friendships WHERE ${where})`)
        .bind(id,id,id,tag,tag),
      db.prepare('DELETE FROM rooms WHERE guest IS NULL AND friendship IN (SELECT id FROM friendships WHERE '+where+')').bind(id,tag,tag),
      db.prepare('DELETE FROM friendships WHERE '+where).bind(id,tag,tag),
    ])
    return result[2].meta.changes===1
  }
  const sql=(op==='accept'?'UPDATE friendships SET accepted=1':'DELETE FROM friendships')+
    ' WHERE '+member+' AND accepted=0 AND '+(op==='withdraw'?'sender=?':'sender<>?')
  return (await db.prepare(sql).bind(id,tag,tag,tag).run()).meta.changes===1
}
