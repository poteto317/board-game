import assert from 'node:assert/strict'
import test from 'node:test'
import {width,height,courseIds} from '../lib/tag/catalog.ts'
import {createMatch} from '../lib/tag/match.ts'
import {box} from '../app/tag/ink.ts'
import {labelsFor} from '../app/tag/labels.ts'

test('交代直後でも画面の四隅と上下端で「鬼」「あなた」の両方が読める',()=>{
  for(const course of courseIds){
    const m=createMatch({course,seconds:30},['fox','rabbit'],0)
    for(const x of [52,78,300,498,width-75,width-52])for(const y of [52,60,97,100,358,height-60,height-52]){
      for(const shift of [-12,0,12]){
        Object.assign(m.runners[0],{x,y})
        Object.assign(m.runners[1],{x:Math.min(width-52,Math.max(52,x+shift)),y})
        const labels=labelsFor(m,1),[it,me]=labels
        assert.deepEqual(labels.map(l=>l.title),['鬼','あなた'])
        for(const l of [...labels,...labelsFor(m,0)]){
          assert.ok(l.x>=l.w/2+4&&l.x<=width-l.w/2-4)
          assert.ok(l.y>=30&&l.y<=height-24)
        }
        assert.ok(Math.abs(it.x-me.x)>=(it.w+me.w)/2+6||Math.abs(it.y-me.y)>=53,
          JSON.stringify({course,x,y,shift,labels}))
      }
    }
    assert.equal(labelsFor(m,0)[0].title,'あなた・鬼')
    assert.equal(labelsFor(m,0).length,1)
  }
})

test('roundRect がない端末でも、短辺からはみ出さない角丸を描ける',()=>{
  const arcs=[]
  const ctx={beginPath(){},moveTo(){},arcTo(...args){arcs.push(args)},closePath(){},fill(){}}
  box(ctx,10,20,30,12,8,'#fff')
  assert.deepEqual(arcs,[[40,20,40,32,6],[40,32,10,32,6],[10,32,10,20,6],[10,20,40,20,6]])
})
