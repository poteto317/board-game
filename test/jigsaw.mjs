import assert from 'node:assert/strict'
import test from 'node:test'
import {createPuzzle, edges, hit, piecePath, place, trayPage} from '../lib/jigsaw/board.ts'

for(const side of [3,4,5,6]){
  const ids=Array.from({length:side*side},(_,i)=>i)
  test(side+'×'+side+' のピースは各1枚、内側の凹凸は相補的で外周だけ直線',()=>{
    const game=createPuzzle(side,()=>0.999)
    assert.deepEqual([...game.order].sort((a,b)=>a-b),ids)
    assert.notDeepEqual(game.order,ids)
    for(const i of ids){
      const [top,right,bottom,left]=edges(side,i)
      assert.equal(top===0,i<side)
      assert.equal(left===0,i%side===0)
      assert.equal(bottom===0,i>=ids.length-side)
      assert.equal(right===0,i%side===side-1)
      if(bottom)assert.equal(bottom,-edges(side,i+side)[0])
      if(right)assert.equal(right,-edges(side,i+1)[3])
      const path=piecePath(side,i)
      assert.match(path,/^M0 0.*C.*Z$/)
      assert.doesNotMatch(path,/NaN|undefined|Infinity/)
      assert.equal(path.match(/C/g).length,edges(side,i).filter(Boolean).length*4)
    }
  })
  test(side+'×'+side+' の誤答・重複・盤外・正解・完成・再プレイ',()=>{
    let game=createPuzzle(side)
    assert.equal(place(game,0,1),game)
    for(const i of [-1,side*side,1.5,NaN])assert.equal(place(game,i,i),game)
    assert.deepEqual(place(game,0,0).placed,[0])
    assert.equal(game.placed.length,0)
    for(const id of game.order){
      const next=place(game,id,id)
      assert.equal(next.placed.length,game.placed.length+1)
      assert.equal(place(next,id,id),next)
      game=next
    }
    assert.deepEqual(game.placed,game.order)
    assert.equal(createPuzzle(side).placed.length,0)
  })
}

test('画面の原点や縮尺、右と下の境界、無効な寸法を区別する',()=>{
  const rect={left:50,top:80,width:300,height:300}
  for(const [x,y,cell] of [[50,80,0],[149.9,179.9,0],[150,180,4],[349.9,379,8],[350,80,-1],[49,110,-1],[80,380,-1],[50,79,-1],[NaN,55,-1]]){
    assert.equal(hit(3,rect,x,y),cell)
  }
  assert.equal(hit(3,{...rect,width:0},60,100),-1)
  for(const n of [2,3.5,7,NaN,Infinity])assert.throws(()=>createPuzzle(n))
})

test('最終ページが消えると前に戻し、最後の1枚が置けたら空のトレーにする',()=>{
  let game=createPuzzle(6)
  const page=()=>trayPage(game,3)
  assert.equal(page().pages,4)
  assert.deepEqual(page().visible,game.order.slice(-9))
  for(let k=0;k<26;k++)game=place(game,k,k)
  assert.deepEqual(page(),{count:10,page:1,pages:2,visible:game.order.filter(i=>i>=26).slice(-1)})
  game=place(game,26,26)
  assert.deepEqual(page(),{count:9,page:0,pages:1,visible:game.order.filter(i=>i>=27)})
  for(let k=27;k<35;k++)game=place(game,k,k)
  assert.deepEqual(page(),{count:1,page:0,pages:1,visible:[35]})
  assert.deepEqual(trayPage(place(game,35,35),0),{count:0,page:0,pages:0,visible:[]})
})
