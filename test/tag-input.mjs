import test from 'node:test'
import assert from 'node:assert/strict'
import {controls} from '../app/tag/input.ts'
import {stand} from '../lib/tag/motion.ts'

function setup(){
  const win=new EventTarget(),stick=new EventTarget(),field=new EventTarget(),dash=new EventTarget()
  stick.getBoundingClientRect=()=>({left:0,top:0,width:120,height:120})
  let last
  const input=controls(win,stick,field,dash,v=>{last=v})
  function send(target,type,values={}){
    const e=Object.assign(new Event(type,{cancelable:true}),values)
    target.dispatchEvent(e)
    return e
  }
  const pointer=(target,type,id,x=0,y=0)=>send(target,type,{button:0,pointerId:id,clientX:x,clientY:y})
  const key=(code,type='keydown')=>send(win,type,{code})
  return {win,stick,field,dash,input,pointer,key,send,last:()=>last}
}

test('斜め入力は1に収まり、反復キーで速くならず、左右のShift・スペースは別に扱う',()=>{
  const {input,key}=setup()
  assert.ok(key('ArrowRight').defaultPrevented)
  key('KeyW')
  key('KeyW')
  key('ShiftLeft')
  key('Space')
  key('ShiftLeft','keyup')
  const d=input.read()
  assert.ok(d.dash&&d.x>0&&d.y<0&&Math.abs(Math.hypot(d.x,d.y)-1)<1e-7)
  key('KeyW','keyup')
  key('Space','keyup')
  assert.deepEqual(input.read(),{x:1,y:0,dash:false})
  key('ArrowRight','keyup')
  assert.deepEqual(input.read(),stand)
})
test('別の指のキャンセルや追加の押下がスティックを奪わない',()=>{
  const {input,pointer,stick,field,dash,win,last}=setup()
  pointer(stick,'pointerdown',4,99,60)
  pointer(field,'pointerdown',6,12,10)
  pointer(win,'pointermove',6,9,20)
  pointer(dash,'pointerdown',7)
  assert.deepEqual(input.read(),{x:1,y:0,dash:true})
  pointer(win,'pointercancel',7)
  assert.deepEqual(last(),{x:1,y:0,dash:false})
  pointer(dash,'pointerdown',8)
  pointer(stick,'lostpointercapture',4)
  assert.deepEqual(input.read(),{x:0,y:0,dash:true})
  pointer(win,'pointerup',8)
  assert.deepEqual(input.read(),stand)
})
test('場内ドラッグの中心、フォーカス喪失・回転・画面閉鎖・操作部の破棄',()=>{
  const {input,pointer,field,win,key,send}=setup()
  for(const event of ['blur','orientationchange','pagehide','resize']){
    pointer(field,'pointerdown',2,102,307)
    assert.deepEqual(input.read(),stand)
    pointer(win,'pointermove',2,102,264)
    key('ShiftRight')
    assert.deepEqual(input.read(),{x:0,y:-1,dash:true})
    send(win,event)
    send(win,'keydown',{code:'ShiftRight',repeat:true})
    assert.deepEqual(input.read(),stand)
  }
  key('KeyW')
  input.dispose()
  key('KeyD')
  assert.deepEqual(input.read(),stand)
})
