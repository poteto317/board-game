import {albumSize,playerLimit,totalLimit,type Album,type Entry} from './album.ts'

const day=86400000,jst=9*3600000
const startOfDay=(now:number)=>Math.floor((now+jst)/day)*day-jst
// The upstream deadline is 90s. A lost worker must not lock the album forever.
const lease=120000

export function albumStore(db:D1Database,owner:string){
  async function list(enabled:boolean,now:number):Promise<Album>{
    const start=startOfDay(now)
    const usage=await db.prepare(`SELECT COUNT(*) AS total,COUNT(CASE WHEN owner=? THEN 1 END) AS mine,
      EXISTS(SELECT 1 FROM jigsaw_art WHERE owner=? AND state='making' AND created>?) AS busy
      FROM jigsaw_art WHERE created>=? AND created<?`)
      .bind(owner,owner,now-lease,start,start+day).first<{total:number,mine:number,busy:number}>()
    if(!usage)throw Error('Album unavailable')
    const {results:pictures}=await db.prepare(`SELECT id,created,subject,style FROM jigsaw_art
      WHERE owner=? AND state='ready' ORDER BY created DESC,rowid DESC LIMIT ?`)
      .bind(owner,albumSize).all<Entry>()
    const left=Math.max(0,Math.min(playerLimit-usage.mine,totalLimit-usage.total))
    return {pictures,left,busy:!!usage.busy,enabled}
  }

  async function reserve({id,subject,style}:Omit<Entry,'created'>,now=Date.now){
    await db.prepare("DELETE FROM jigsaw_art WHERE created<? AND state<>'ready'").bind(now()-7*day).run()
    // The cleanup can cross midnight. Determine the quota day just before reserving.
    const created=now(),start=startOfDay(created)
    // Check every limit in the write itself. A client-side counter or a separate
    // SELECT followed by INSERT would let concurrent workers take the same slot.
    const row=await db.prepare(`INSERT INTO jigsaw_art(owner,id,created,subject,style,state)
      SELECT ?,?,?,?,?,'making'
      WHERE (SELECT COUNT(*) FROM jigsaw_art WHERE created>=? AND created<?)<?
      AND (SELECT COUNT(*) FROM jigsaw_art WHERE owner=? AND created>=? AND created<?)<?
      AND (SELECT COUNT(*) FROM jigsaw_art WHERE owner=? AND state='ready')<?
      AND NOT EXISTS(SELECT 1 FROM jigsaw_art WHERE owner=? AND state='making' AND created>?)
      ON CONFLICT(owner,id) DO NOTHING RETURNING id`)
      .bind(owner,id,created,subject,style,start,start+day,totalLimit,owner,start,start+day,playerLimit,
        owner,albumSize,owner,created-lease).first()
    return !!row
  }

  async function retire(id:string,state:'making'|'ready'){
    const result=await db.prepare(`UPDATE jigsaw_art SET state='closed',jpeg=NULL,subject=NULL,style=NULL
      WHERE owner=? AND id=? AND state=?`).bind(owner,id,state).run()
    return result.meta.changes===1
  }

  async function finish(id:string,jpeg:string|null){
    if(jpeg===null)return retire(id,'making')
    // Insertion order, not worker clock order, determines which reservation won.
    const result=await db.prepare(`UPDATE jigsaw_art SET state='ready',jpeg=?
      WHERE owner=? AND id=? AND state='making' AND NOT EXISTS
      (SELECT 1 FROM jigsaw_art AS later WHERE later.owner=? AND later.rowid>jigsaw_art.rowid)`)
      .bind(jpeg,owner,id,owner).run()
    return result.meta.changes===1
  }

  async function read(id:string){
    const row=await db.prepare("SELECT jpeg FROM jigsaw_art WHERE owner=? AND id=? AND state='ready'")
      .bind(owner,id).first<{jpeg:string}>()
    return row?.jpeg??null
  }

  return {list,reserve,finish,read,remove:(id:string)=>retire(id,'ready')}
}
