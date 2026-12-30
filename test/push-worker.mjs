import test from 'node:test'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
const origin='https://banbiyori.example'
const script=await readFile(new URL('../public/sw.js',import.meta.url),'utf8')

function setup(pages=[]){
  const handlers={},notifications=[],opened=[]
  const self={
    addEventListener:(type,handler)=>{handlers[type]=handler},
    registration:{showNotification:async(title,opts)=>notifications.push({title,...opts})},
    clients:{matchAll:async()=>pages,openWindow:async url=>opened.push(url)}
  }
  runInNewContext(script,{URL,location:{origin},self})
  const dispatch=async(type,event)=>{
    let promise
    handlers[type]({...event,waitUntil:p=>{promise=p}})
    assert.ok(promise)
    await promise
  }
  return {notifications,opened,dispatch}
}

test('Background push displays requests, all game invites and tests without private details',async()=>{
  const {notifications:n,dispatch}=setup()
  const cases=[
    ['request',null,'フレンド申請'],['test',null,'テスト通知'],
    ['invite','chess','チェス'],['invite','shogi','将棋'],['invite','go','囲碁'],['invite','gomoku','五目並べ'],['invite','reversi','リバーシ'],['invite','mahjong','麻雀'],['invite','daifugo','大富豪'],['invite','poker','ポーカー'],['invite','hockey','エアホッケー'],['invite','tag','鬼ごっこ'],['invite','speed','スピード'],['invite','memory','神経衰弱'],['invite','billiards','ビリヤード'],['invite','bowling','ボウリング']
  ]
  for(const [type,game,text] of cases){
    await dispatch('push',{data:{json:()=>({type,game,title:'untrusted',name:'unknown',url:'https://example.net/',code:123456})}})
    const message=n.at(-1)
    assert.ok(message.title.includes(text))
    assert.equal(message.tag,'banbiyori-'+type)
    assert.equal(message.renotify,true)
    assert.equal(message.icon,'/icon-192.png')
    assert.equal(message.data.kind,type)
    assert.doesNotMatch(JSON.stringify(message),/untrusted|unknown|example.net|123456/)
  }
  assert.equal(n.length,cases.length)
  await dispatch('push',{data:{json:()=>({type:'invite',game:'uno'})}})
  assert.equal(n.at(-1).title,'対戦の招待が届きました')
  assert.ok(!n.at(-1).title.includes('UNO'))
})

test('Missing or malformed messages still give a visible, neutral notification',async()=>{
  const {dispatch,notifications}=setup()
  await dispatch('push',{})
  await dispatch('push',{data:{json:()=>{throw new SyntaxError()}}})
  await dispatch('push',{data:{json:()=>({type:'invite',game:'constructor'})}})
  assert.equal(notifications.length,3)
  assert.match(notifications[0].title,/ボードゲーム/)
  assert.doesNotMatch(notifications[2].title,/function/)
})

test('Notification tap only opens the authenticated inbox, never joins or follows URL data',async()=>{
  for(const pages of [[],[{url:origin+'/other'}],[{url:origin+'/',frameType:'nested'}],
    [{url:origin+'/',focus:async()=>{throw Error('closed')}}]]){
    const {dispatch,opened}=setup(pages)
    let closed=false
    await dispatch('notificationclick',{notification:{
      data:{kind:'invite',url:'https://example.invalid/',room:'123456'},close(){closed=true}
    }})
    assert.equal(closed,true)
    assert.deepEqual(opened,['/?account=1&friends=1'])
  }
})

test('An existing game receives a focus message instead of being navigated or discarded',async()=>{
  const messages=[]
  let focused=false
  const {dispatch,opened}=setup([{url:origin+'/?match=test',focus:async()=>{focused=true},postMessage:e=>messages.push(e)}])
  await dispatch('notificationclick',{notification:{data:{kind:'request'},close(){}}})
  assert.deepEqual(opened,[])
  assert.equal(focused,true)
  assert.deepEqual(JSON.parse(JSON.stringify(messages)),[{type:'banbiyori-open-friends',test:false}])
})
