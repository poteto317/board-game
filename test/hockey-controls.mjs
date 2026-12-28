import assert from 'node:assert/strict'
import test from 'node:test'
import {Controls,logical} from '../lib/hockey/controls.ts'
import {field} from '../lib/hockey/physics.ts'

const f=field(),blue={x:220,y:770},red={x:300,y:95}
test('縦は下、横は左が青。タッチは少し相手側にずれる',()=>{
  assert.deepEqual(logical(.25,.5,true),{x:260,y:675})
  assert.deepEqual(logical(.25,.8,false),{x:130,y:720})
  const c=new Controls('duo')
  assert.ok(c.start(7,blue,'touch',0))
  assert.ok(c.start(9,red,'touch',0))
  const [a,b]=c.targets(f,true)
  assert.ok(a.y<blue.y&&a.y>700&&b.y>red.y&&b.y<165)
})
test('指を交差しても持ち替えず、余分な指やキャンセルは他の側に影響しない',()=>{
  const c=new Controls('duo')
  assert.ok(c.start(6,blue,'touch',0))
  assert.equal(c.start(6,red,'touch',0),false)
  assert.equal(c.start(9,blue,'touch',0),false)
  assert.ok(c.start(2,red,'touch',0))
  c.move(6,red,1)
  c.move(2,blue,1)
  c.release(9)
  const [a,b]=c.targets(f,false)
  assert.equal(a.x,red.x)
  assert.equal(b.x,blue.x)
  c.release(2)
  assert.deepEqual(c.targets(f,false),[a,null])
  c.clear()
  c.move(6,blue,1)
  assert.deepEqual(c.targets(f,false),[null,null])
})
test('マウスは主ボタンだけ。別ボタンを離しても継続、主ボタンが上がれば移動中も解除',()=>{
  const c=new Controls('normal')
  assert.equal(c.start(1,blue,'mouse',2),false)
  assert.ok(c.start(1,blue,'mouse',0))
  assert.equal(c.move(1,blue,3),true)
  assert.equal(c.release(1,1),true)
  assert.deepEqual(c.targets(f,true),[blue,null])
  assert.equal(c.move(1,red,2),false)
  assert.deepEqual(c.targets(f,true),[null,null])
})
test('右ボタンを最後に離したときや、左ボタンだけ離したときは担当を解除する',()=>{
  const c=new Controls('duo')
  for(const buttons of [0,2]){
    assert.ok(c.start(1,blue,'mouse',0))
    c.move(1,blue,3)
    assert.equal(c.release(1,buttons),false)
    assert.deepEqual(c.targets(f,false),[null,null])
  }
})
test('2組のキーとマウスが共存し、横向きの矢印は画面どおりに動く',()=>{
  const c=new Controls('duo')
  assert.ok(c.key('ArrowRight',true))
  assert.ok(c.key('KeyW',true))
  assert.equal(c.key('Enter',true),false)
  assert.equal(c.key('ArrowUp',false),false)
  const [a,b]=c.targets(f,true)
  assert.equal(a.x,260)
  assert.ok(a.y<f.pads[0].y)
  assert.ok(b.x<260)
  assert.equal(b.y,f.pads[1].y)
  c.key('ArrowUp',true)
  const diag=c.targets(f,true)[0]
  assert.ok(diag.x<260)
  assert.ok(Math.abs(Math.hypot(diag.x-260,diag.y-776)-(776-a.y))<.001)
  c.start(1,blue,'mouse',0)
  assert.deepEqual(c.targets(f,true),[blue,b])
  c.clear()
  assert.deepEqual(c.targets(f,true),[null,null])
})
test('CPU戦と練習では赤の操作を拒否し、WASDで青を動かせる',()=>{
  for(const mode of ['lesson','hard','normal','easy']){
    const c=new Controls(mode)
    assert.equal(c.start(2,red,'pen',0),false)
    c.key('KeyA',true)
    const [a,b]=c.targets(f,false)
    assert.ok(a.x<260)
    assert.equal(b,null)
    c.key('KeyA',false)
    assert.deepEqual(c.targets(f,false),[null,null])
  }
})
