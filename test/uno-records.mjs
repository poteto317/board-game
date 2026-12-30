import test from 'node:test'
import assert from 'node:assert/strict'
import {openBook,activeBook} from '../lib/player/book.ts'
import {validEntry} from '../lib/player/records.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {unoPrefix,isUnoResult,parseUno} from '../lib/uno/result.ts'
import {resultFor,saveUno,unoSaveStatus,readUno,unoSummary} from '../lib/uno/records.ts'
import {deal,step,resignMatch} from '../lib/uno/game.ts'
import {cardOf,deckSize} from '../lib/uno/cards.ts'
import {loadRoom,rememberRoom,keepUnoSeat,rejectUnoRematch,unoVotePending,clearRoom,clearGuestSeats,ticketFor} from '../lib/roomResume.ts'

function pick(color,kind){
  for(let id=0;id<deckSize;id++){
    const c=cardOf(id)
    if(c.color===color&&c.kind===kind)return id
  }
  throw Error('missing '+color+':'+kind)
}
const idA='a'.repeat(32)
const idB='b'.repeat(32)
const sample={id:idA,at:1700000000000,mode:'online',count:2,level:'normal',place:1,score:42,result:'win',quit:false}

function memoryStorage(t){
  const data=new Map()
  const store={
    get length(){return data.size},key:n=>[...data.keys()][n],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }
  for(const name of ['localStorage','sessionStorage','indexedDB']){
    const before=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,get(){return name==='indexedDB'?undefined:store}})
    t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else delete globalThis[name]})
  }
}

test('成績の9キー固定検証と整合性',()=>{
  assert.equal(isUnoResult(sample),true)
  assert.equal(isUnoResult({...sample,extra:1}),false)
  assert.equal(isUnoResult({...sample,score:-1}),false)
  assert.equal(isUnoResult({...sample,score:4001}),false)
  assert.equal(isUnoResult({...sample,place:2}),false)
  assert.equal(isUnoResult({...sample,result:'draw',score:0,place:1}),true)
  assert.equal(isUnoResult({...sample,result:'draw',score:5,place:1}),false)
  assert.equal(isUnoResult({...sample,result:'loss',score:0,place:2}),true)
  assert.equal(isUnoResult({...sample,result:'loss',score:1,place:2}),false)
  assert.equal(isUnoResult({...sample,quit:true,mode:'online',place:null,result:'loss',score:0}),true)
  assert.equal(isUnoResult({...sample,quit:true,mode:'cpu',place:null,result:'loss',score:0}),false)
  assert.equal(isUnoResult({...sample,quit:true,mode:'online',place:2,result:'loss',score:0}),false)
  assert.equal(isUnoResult({...sample,quit:true,mode:'online',place:null,result:'win',score:0}),false)
  assert.equal(validEntry({key:unoPrefix+idA,value:JSON.stringify(sample),revision:0}),true)
  assert.equal(validEntry({key:unoPrefix+idA,value:JSON.stringify(sample),revision:1}),false)
  assert.equal(validEntry({key:unoPrefix+idB,value:JSON.stringify(sample),revision:0}),false)
  assert.equal(validEntry({key:unoPrefix+idA,value:' '.repeat(513),revision:0}),false)
  const seat={code:'123456',table:idA,game:{kind:'uno'},expires:Date.now()+60000}
  assert.equal(validEntry({key:'banbiyori-seat-v1',value:JSON.stringify(seat),revision:0}),true)
  assert.equal(validEntry({key:'banbiyori-seat-v1',value:JSON.stringify({...seat,extra:1}),revision:0}),false)
  assert.equal(guestRecordKey(unoPrefix+idA),true)
  assert.equal(parseUno(JSON.stringify(sample))?.id,idA)
})

test('resultFor と unoSummary が勝敗・引き分け・途中投了を正しく集計する',()=>{
  const r1=pick('red','1'),b9=pick('blue','9')
  let m=deal(2,0,()=>0,{hands:[[r1],[b9]],deck:[],discard:[],topCard:pick('red','2'),activeColor:'red',turn:0})
  m=step(m,0,{key:'play',card:r1,uno:true})
  const w=resultFor(m,0,'cpu','hard',{id:idA,at:100})
  const l=resultFor(m,1,'cpu','hard',{id:idB,at:100})
  assert.deepEqual([w.result,w.place,w.score,w.quit],['win',1,9,false])
  assert.deepEqual([l.result,l.place,l.score,l.quit],['loss',2,0,false])
  const mr=resignMatch(deal(3,0,()=>0,{hands:[[r1],[b9],[pick('green','1')]],deck:[],discard:[],topCard:pick('red','2'),activeColor:'red',turn:0}),0,[0,1,2])
  const qr=resultFor(mr,0,'online','normal',{id:'c'.repeat(32),at:200},true)
  assert.deepEqual([qr.result,qr.place,qr.score,qr.quit],['loss',null,0,true])
  const s=unoSummary([w,l,{...sample,id:'d'.repeat(32),result:'draw',score:0,level:'hard'}],'hard')
  assert.deepEqual([s.played,s.wins,s.losses,s.draws,s.rate],[3,1,1,1,0.5])
})

// openBook() は同一ドキュメントに1度だけ開けるためゲスト検証を先に実行する
test('ゲストは成績を永続領域に書かず、再戦投票中の他席更新では復帰鍵を消さない。noRematchでは消去する',t=>{
  memoryStorage(t)
  clearGuestSeats()
  const base={un:1,table:'2'.repeat(32),code:'654321',version:9,expires:Date.now()+60000,round:2,votes:[],seat:1,paired:true,tick:false,token:'G',names:['a','b'],options:{count:2,people:2,level:'normal'}}
  const finished={...base,game:{kind:'uno',outcome:true},record:sample}
  assert.equal(saveUno(sample),false)
  assert.equal(keepUnoSeat(finished),true)
  // 他席(0)の票だけが増えた更新でも voting ガードで鍵を消さない
  assert.equal(rememberRoom({...finished,version:10,votes:[0]}),true)
  assert.equal(ticketFor('654321'),'G')
  // noRematch 拒否時は voting ガードをバイパスして鍵を消去する
  assert.equal(rejectUnoRematch(finished),true)
  assert.equal(ticketFor('654321'),null)
  assert.equal(loadRoom().resume,null)
  clearGuestSeats()
  // game.outcome && !record の場合も安全に席を解放する
  assert.equal(rememberRoom({...base,game:{kind:'uno',outcome:true}}),true)
  assert.equal(loadRoom().resume,null)
})

test('L-8555: 保存失敗中の再戦・途中投了・部屋失効・noRematchでも結果と再試行が残り、同期完了で席が解放される',async t=>{
  memoryStorage(t)
  clearGuestSeats()
  openBook({name:'あか',tag:'0123456789'},[])
  const book=activeBook()
  // flush を保留して未同期（saving）状態を再現
  t.mock.method(book,'flush',async()=>{})
  const base={un:1,table:'1'.repeat(32),code:'123456',version:5,expires:Date.now()+60000,round:1,votes:[],seat:0,paired:true,tick:false,token:'T',names:['a','b'],options:{count:2,people:2,level:'normal'}}
  // 途中投了（game.outcome なし、record.quit=true）で未同期中は席を保持
  const quitRecord={...sample,id:'e'.repeat(32),quit:true,place:null,result:'loss',score:0}
  const quitRoom={...base,game:{kind:'uno'},record:quitRecord}
  assert.equal(rememberRoom(quitRoom),true)
  assert.equal(unoSaveStatus(quitRecord),'saving')
  assert.equal(loadRoom().resume?.code,'123456')
  // 2回目の rememberRoom でも watchPlayer リスナーが重複せず、同じ結果が1件だけ残る
  assert.equal(rememberRoom(quitRoom),true)
  // 部屋失効後も記録と再試行は失われない
  clearRoom(quitRoom)
  assert.equal(readUno('online').filter(r=>r.id===quitRecord.id).length,1)
  assert.equal(unoSaveStatus(quitRecord),'saving')
  // clearRoom で席を破棄した後は watchScoreRelease のリスナーが残らず、別同期完了でも誤動作しない
  book.write('banbiyori-seat-v1',JSON.stringify({code:'999999',table:'b'.repeat(32),game:{kind:'uno'},expires:Date.now()+60000}))
  assert.equal(loadRoom().resume?.code,'999999')
  // 通常終局: 同期完了前に keepUnoSeat、さらに noRematch 拒否でも未同期成績があれば席を保持し監視を再登録
  const winRoom={...base,game:{kind:'uno',outcome:true},record:sample}
  assert.equal(rememberRoom(winRoom),true)
  assert.equal(loadRoom().resume?.code,'123456')
  assert.equal(keepUnoSeat(winRoom),true)
  assert.equal(unoVotePending({...winRoom,votes:[0]}),true)
  assert.equal(rejectUnoRematch(winRoom),true)
  assert.equal(loadRoom().resume?.code,'123456')
  // 重複保存しても1件のまま
  assert.equal(saveUno(sample),true)
  assert.equal(readUno('online').filter(r=>r.id===sample.id).length,1)
  book.close()
})
