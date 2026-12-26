import type {PushSubscription} from '@block65/webcrypto-web-push'
import {deviceId,seal,unseal,type PushConfig} from './config.ts'
import type {Preferences} from './types.ts'

export type Device={
  id:string;owner:string;revision:string;address:string;updated:number;requests:number;invites:number
}

export const preferences=(device:Device)=>({requests:!!device.requests,invites:!!device.invites})

// Browser-generated keys never appear in a response. A second owner must
// create a fresh browser subscription instead of taking over this one.
export async function findDevice(db:D1Database,config:PushConfig,owner:string,sub:PushSubscription){
  const id=await deviceId(sub)
  const device=await db.prepare('SELECT * FROM push_devices WHERE id=? AND owner=?').bind(id,owner).first<Device>()
  if(!device)return
  const stored=await unseal(config,device)
  if(stored.keys.auth===sub.keys.auth&&stored.keys.p256dh===sub.keys.p256dh)return device
}

const maxDevices=12
export async function register(db:D1Database,config:PushConfig,owner:string,sub:PushSubscription,prefs:Preferences,previous?:Device){
  const id=await deviceId(sub),revision=crypto.randomUUID(),updated=Date.now()
  const address=await seal(config,{id,owner,revision},sub)
  const values=[address,revision,+prefs.requests,+prefs.invites,updated]
  // Keep a slow unregister or failed delivery from touching a re-enabled device.
  const query=previous?
    db.prepare('UPDATE push_devices SET address=?,revision=?,requests=?,invites=?,updated=? WHERE id=? AND owner=? AND revision=?')
      .bind(...values,id,owner,previous.revision):
    db.prepare(`INSERT OR IGNORE INTO push_devices (id,owner,address,revision,requests,invites,updated)
      SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM push_devices WHERE owner=?)<?`)
      .bind(id,owner,...values,owner,maxDevices)
  return (await query.run()).meta.changes===1
}
export async function forget(db:D1Database,device:Device){
  return (await db.prepare('DELETE FROM push_devices WHERE id=? AND owner=? AND revision=?')
    .bind(device.id,device.owner,device.revision).run()).meta.changes===1
}

export async function targets(db:D1Database,tag:string,type:'request'|'invite'){
  const column=type==='request'?'requests':'invites'
  const query=db.prepare(`SELECT d.* FROM push_devices d JOIN players p ON p.owner=d.owner
    WHERE p.tag=? AND d.${column}=1 ORDER BY d.updated DESC LIMIT ?`).bind(tag,maxDevices)
  return (await query.all<Device>()).results
}
