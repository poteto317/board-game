import {newResultId} from '../results.ts'
import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {decide,participant,supported,type Room} from './policy.ts'

export async function audienceRequest(db:D1Database,row:Row,r:Room,id:string,cmd:Command){
  for(let attempt=0;attempt<5;attempt++){
    const current=participant(row,r,id,cmd)
    if(typeof current==='string')return failure(current,current==='denied'?403:409)
    if(cmd.decision===undefined)return reply(current.settings)
    const next=decide(current,id,cmd)
    if(typeof next==='string')return failure(next,next==='denied'?403:next==='invalid'?400:409)
    // The match may have started since the read. Compare gameplay and
    // consent independently so a vote never changes the playable revision.
    const updated=await db.prepare(`UPDATE rooms SET audience=?,audience_key=?
      WHERE code=? AND host=? AND revision=? AND expires=? AND expires>? AND audience IS ?
      AND json_extract(state,'$.table') IS ? AND json_extract(state,'$.watchId') IS ? RETURNING *`)
      .bind(JSON.stringify(next),next.phase==='on'?newResultId():null,row.code,row.host,row.revision,row.expires,Date.now(),row.audience,
        'table' in r?r.table:null,'watchId' in r?r.watchId??null:null).first<Row>()
    if(updated){
      const result=participant(updated,r,id,cmd)
      return typeof result==='string'?failure('conflict',409):reply(result.settings)
    }
    const latest=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?').bind(row.code,Date.now()).first<Row>()
    if(!latest||latest.host!==row.host)return failure('missing',404)
    const state=JSON.parse(latest.state)
    if(!supported(state))return failure('missing',404)
    r=state
    row=latest
  }
  return failure('conflict',409)
}
