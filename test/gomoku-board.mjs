import assert from 'node:assert/strict'
import test from 'node:test'
import {GomokuBoard} from '../lib/cpu/gomokuBoard.ts'
import {threat} from '../lib/cpu/gomokuShapes.ts'
import {play} from '../lib/game.ts'
import {at,positions} from './gomoku-positions.mjs'

const snapshot=b=>[b.stones,b.kind,b.order,b.count,b.value,b.lo,b.hi,b.turn,b.ply].map(v=>typeof v==='number'?v:[...v])

test('incremental updates always equal a freshly loaded board and undo exactly',()=>{
  const board=new GomokuBoard(),fresh=new GomokuBoard()
  const stack=[]
  let last
  for(const pos of positions(12)){
    if(!pos.ply){
      while(stack.length){const {i,before}=stack.pop();board.undo(i);assert.deepEqual(snapshot(board),before)}
      board.load(pos.cells,pos.turn)
    }else{
      stack.push({i:pos.last.to,before:snapshot(board)})
      board.play(pos.last.to)
    }
    assert.deepEqual(snapshot(board),snapshot(fresh.load(pos.cells,pos.turn)))
    last=pos
  }
  assert.ok(last.ply>10)
})

test('shapes agree with the rules and with counting stones one by one',()=>{
  const board=new GomokuBoard(),directions=[[1,0],[0,1],[1,1],[1,-1]]
  const line=(cells,i,[dx,dy],team)=>{
    let n=1
    for(const s of [-1,1])for(let x=i%15+s*dx,y=Math.floor(i/15)+s*dy;x>=0&&x<15&&y>=0&&y<15&&cells[at(x,y)]===team;x+=s*dx,y+=s*dy)n++
    return n
  }
  // Empty squares that complete five through the centre, in one direction.
  const fives=(cells,i,[dx,dy],team)=>[-4,-3,-2,-1,1,2,3,4].flatMap(k=>{
    const x=i%15+k*dx,y=Math.floor(i/15)+k*dy
    if(x<0||x>=15||y<0||y>=15||cells[at(x,y)])return []
    const next=[...cells];next[at(x,y)]=team
    return line(next,i,[dx,dy],team)>=5?[at(x,y)]:[]
  })
  let n=0
  const seen=new Set()
  for(const pos of positions(30,5)){
    if(pos.ply%3)continue
    board.load(pos.cells,pos.turn)
    for(const [p,team] of ['b','w'].entries())for(let i=0;i<225;i++){
      if(pos.cells[i]){assert.equal(board.kind[225*p+i],0);continue}
      const cells=[...pos.cells];cells[i]=team
      const five=directions.some(d=>line(cells,i,d,team)>=5)
      const counts=directions.map(d=>fives(cells,i,d,team).length)
      const kind=board.kind[225*p+i]
      assert.equal(kind===threat.five,five)
      if(!five){
        assert.equal(kind>=threat.four,counts.some(Boolean))
        assert.equal(kind===threat.wins,counts.some(c=>c>1)||counts.filter(Boolean).length>1)
      }
      if(p===pos.turn){
        const result=play(pos,{to:i}).outcome
        assert.equal(result?.winner===pos.turn,five)
      }
      seen.add(kind);n++
    }
  }
  assert.ok(n>10000)
  for(const kind of Object.values(threat))assert.ok(seen.has(kind),'threat '+kind)
})

test('swapping the colours swaps every value',()=>{
  const a=new GomokuBoard(),b=new GomokuBoard()
  for(const pos of positions(4,3)){
    a.load(pos.cells,pos.turn)
    b.load(pos.cells.map(c=>c==='b'?'w':c==='w'?'b':''),1-pos.turn)
    assert.deepEqual([...a.kind.slice(0,225)],[...b.kind.slice(225)])
    assert.deepEqual([...a.value],[...b.value].reverse())
  }
})

test('both halves of the position key carry information of their own',()=>{
  const board=new GomokuBoard(),{lo,hi}=board.load(Array(225).fill(''),0)
  const basis=[]
  for(const stone of ['b','w'])for(let i=0;i<225;i++){
    const cells=Array(225).fill('');cells[i]=stone
    board.load(cells,0)
    let v=BigInt((board.lo^lo)>>>0)<<32n|BigInt((board.hi^hi)>>>0)
    for(const b of basis)if((v^b)<v)v^=b
    if(v)basis.push(v)
  }
  // Keys from a plain shift register span only 32 of the 64 dimensions.
  assert.equal(basis.length,64)
})
