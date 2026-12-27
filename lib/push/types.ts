import type {GameKind} from '../game.ts'

export type Preferences={requests:boolean;invites:boolean}
export type Alert={type:'request'}|{type:'invite';game:GameKind}|{type:'test'}
export type Notify=(recipient:string,sender:string,event:Exclude<Alert,{type:'test'}>)=>void|Promise<void>
export type PushStatus={publicKey?:string;settings?:Preferences;error?:string;sent?:boolean}
export type PushCommand='status'|'save'|'remove'|'test'
