import assert from 'node:assert/strict'
import test from 'node:test'
import {afterReply} from '../app/hockey/intent.ts'

const before={seat:1,status:'playing',round:2,run:5}
const command=type=>({type,round:2,run:5})
const quit=command('quit'),pause=command('pause')
const stopped={...before,status:'paused',run:6,pausedBy:1}

test('別画面で試合が進んだ後は古い終了要求を再送しない',()=>{
  assert.equal(afterReply(quit,undefined,before,stopped),undefined)
  assert.equal(afterReply(quit,undefined,before,{...before,run:7}),undefined)
  assert.equal(afterReply(quit,undefined,before,{...before,round:3}),undefined)
  assert.equal(afterReply(quit,command('watch'),before,{...before,status:'over'}),undefined)
  assert.equal(afterReply(quit,quit,before,{...before,status:'closed'}),undefined)
  assert.deepEqual(afterReply(quit,undefined,before,before),quit)
})

test('自分の一時停止の完了直前に終了したときだけ続けて送る。準備の撤回は開始と重なっても止める',()=>{
  assert.deepEqual(afterReply(quit,pause,before,stopped),{...quit,run:6})
  assert.equal(afterReply(quit,pause,before,{...stopped,pausedBy:0}),undefined)
  assert.equal(afterReply(quit,pause,before,{...stopped,run:8}),undefined)
  const waiting={...before,status:'standby'}
  const playing={...before,run:6}
  assert.deepEqual(afterReply(pause,command('ready'),waiting,playing),{...pause,run:6})
  assert.equal(afterReply(pause,undefined,before,{...playing,run:7}),undefined)
  assert.equal(afterReply(command('ready'),undefined,waiting,playing),undefined)
})
