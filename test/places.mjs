import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,games,play} from '../lib/game.ts'
import {hintLine} from '../lib/hint/types.ts'
import {suggest} from '../lib/hint/suggest.ts'
import {royalReviewer} from '../lib/review/royal.ts'
import {analysisPlaces,coordinate,hintPlaces,movePlaces,moveWords,parts,pointXY,spokenLine} from '../lib/places.ts'

const action=a=>typeof a==='number'?{to:a}:Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a
const position=(k,actions=[],n)=>actions.reduce((p,a)=>play(p,action(a)),initial(k,n))
const ref=(pos,text)=>parts(pos,spokenLine(pos,text)).filter(i=>typeof i==='number')
function allMapped(p,pins,lines){
  for(const text of lines)for(const i of ref(p,text))assert.ok(pins.has(i),coordinate(p,i)+' in '+text)
  assert.equal(new Set([...pins.values()].map(s=>s.shape)).size,pins.size)
}

test('Every legal intersection or square round-trips on each board size, with the right rotation',()=>{
  for(const p of [...games.map(g=>initial(g)),initial('go',13),initial('go',19)]){
    const n=Math.sqrt(p.cells.length)
    for(let i=0;i<p.cells.length;i++){
      const name=coordinate(p,i)
      assert.deepEqual(parts(p,'「'+name+'」に置く'),['「',i,'」に置く'])
      assert.deepEqual(pointXY(i,n,false),[i%n+.5,Math.floor(i/n)+.5])
      assert.deepEqual(pointXY(i,n,true),[n-.5-i%n,n-.5-Math.floor(i/n)])
    }
  }
  assert.deepEqual(ref(initial('go',19),'左上A19から右下T1、H9とJ9の間にI9はない'),[0,360,197,198])
  assert.deepEqual(ref(initial('gomoku'),'A15、I8、O1'),[0,113,224])
  assert.deepEqual(ref(initial('chess'),'e2 → e4'),[52,36])
  assert.deepEqual(ref(initial('shogi'),'7六歩（7七）'),[56,47])
  assert.deepEqual(ref(initial('shogi'),'2二角成（8八）'),[64,16])
  assert.deepEqual(ref(initial('shogi'),'5二金打'),[13])
})

test('Turn numbers, outcomes, scores and invalid partial tokens stay as text',()=>{
  const line='CPU 3手目、1手で詰み、石が19個、4方向、1か所から2か所、13路、19路、3目半、10対8。'
  for(const g of games)assert.deepEqual(parts(initial(g),line),[line])
  assert.deepEqual(ref(initial('chess'),'a11 e20 a0 piece4 Xe4 e4e4 e4A h9 1e4 E4'),[])
  assert.deepEqual(ref(initial('shogi'),'17六、100手、5個、1手、２二、1九歩'),[80])
})

test('Changing the preview keeps every symbol from the explanation at the same location',()=>{
  const rows=[
    initial('reversi'),position('reversi',[19,18,17,9]),
    position('gomoku',[112,127,111,126,113,128]),
    position('go',[1,0,58],19),position('go',[1,0,48],13),initial('go'),
    position('chess',[[53,45],[12,28],[54,38]]),
    position('shogi',[[56,47],[24,33]]),
    position('shogi',[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12]])
  ]
  for(const p of rows){
    const before=structuredClone(p)
    const hint=suggest(p),main=hintPlaces(p,hint)
    const {moves}=hintLine(p,hint)
    assert.equal(main.get(hint.move.to).shape,'target')
    if(hint.move.from!==undefined)assert.equal(main.get(hint.move.from).shape,'origin')
    allMapped(p,main,[hint.goal,hint.reason])
    for(const move of moves){
      const next=hintPlaces(p,hint,move)
      for(const [i,value] of main)assert.deepEqual(next.get(i),value)
      if(move.to>=0)assert.ok(next.has(move.to))
      if(move.from!==undefined)assert.ok(next.has(move.from))
      allMapped(p,next,[hint.goal,hint.reason])
    }
    assert.deepEqual(p,before)
  }
  assert.deepEqual([...hintPlaces(rows[0],suggest(rows[0])).keys()],[19,27])
  assert.equal(hintPlaces(rows[1],suggest(rows[1])).size,3)
  assert.equal(hintPlaces(rows[2],suggest(rows[2])).size,3)
})

test('Actual, recommended and reply moves link to the board, even when branches overlap',()=>{
  const p=position('chess',[[53,45],[12,28]])
  const move={from:54,to:38},review=royalReviewer()
  const item={...review(p,play(p,move)),move}
  const pins=analysisPlaces(p,item)
  assert.equal(pins.get(38).shape,'played')
  assert.equal(pins.get(42).shape,'target')
  assert.equal(pins.get(39).shape,'reply')
  assert.ok(pins.has(3)&&pins.has(57)&&pins.has(46)&&pins.has(54))
  allMapped(p,pins,[item.title,item.reason,item.tip])
  const same=analysisPlaces(p,{move,better:move,reply:{from:3,to:38},title:'',reason:'g4とg4',tip:'g2'})
  assert.deepEqual([...same.keys()],[38,54,3])
})

test('Action labels distinguish drops, optional promotion, special moves and no-board controls',()=>{
  const p=position('shogi',[[56,47],[24,33]])
  assert.deepEqual(moveWords(p,{from:64,to:16,promotion:'+'}),{start:'角',end:'ここで成る'})
  assert.deepEqual(moveWords(p,{from:64,to:16}),{start:'角',end:'ここで成らない'})
  assert.equal(moveWords(p,{drop:'g',to:13}).end,'ここに金を打つ')
  assert.equal(moveWords(initial('chess'),{from:60,to:62}).end,'キャスリング')
  assert.equal(moveWords(initial('chess'),{from:48,to:0,promotion:'q'}).end,'クイーンに昇格')
  for(const [pos,control,word] of [[p,'declare','入玉宣言'],[initial('go'),'pass','パス']]){
    const move={control,to:-1}
    assert.equal(movePlaces(pos,move).size,0)
    assert.equal(hintPlaces(pos,{move,goal:word,reason:word}).size,0)
    assert.equal(moveWords(pos,move).end,word)
  }
  assert.equal(movePlaces(p).size,0)
  assert.equal(hintPlaces(p).size,0)
})
