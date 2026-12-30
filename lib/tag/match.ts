import {courses,hz,type ActorId,type Options} from './catalog.ts'
import {clearPath,distance,halt,move,spawn,stand,type Input,type Runner} from './motion.ts'

export const touchRadius=60, protection=36
export type PlayerState=Runner&{tags:number;trap:number;stuck:number;freeze:number}
export type Match={
  options:Options;runners:PlayerState[];tick:number;limit:number
  it:number;previous:number;lock:number
}
export function initialIt(count:number,random=Math.random){
  return Math.floor(random()*count)
}
export function createMatch(options:Options,actors:ActorId[],it:number):Match{
  const c=courses[options.course]
  const runners=actors.map((actor,i)=>({
    ...spawn(actor,c.starts[i]),tags:0,trap:-1,stuck:0,freeze:0
  }))
  return {options:{...options},runners,tick:-3*hz,limit:options.seconds*hz,it,previous:-1,lock:0}
}

// Called by the client for short visual predictions too. Only step() can
// change who is it or advance the official clock.
export function advancePlayer(m:Match,i:number,input:Input){
  const r=m.runners[i],course=courses[m.options.course]
  if(r.freeze>0||r.stuck>0){
    if(r.freeze>0)r.freeze--
    if(r.stuck>0)r.stuck--
    halt(r)
    return false
  }
  move(r,input,course,i===m.it)
  const index=course.traps.findIndex(t=>distance(r,t)<=t.r)
  if(index>=0&&r.trap!==index){
    r.stuck=course.traps[index].kind==='pit'?42:27
    r.speed=0
    r.dash=false
  }
  r.trap=index
  return !r.stuck
}

function transfer(m:Match){
  const it=m.runners[m.it]
  let nearest=Infinity,next=-1
  for(const [i,r] of m.runners.entries()){
    if(i===m.it||i===m.previous)continue
    const d=distance(r,it)
    if(d>touchRadius||d>=nearest||!clearPath(it,r,courses[m.options.course],0))continue
    nearest=d
    next=i
  }
  if(next<0)return
  it.tags++
  m.previous=m.it
  m.it=next
  m.lock=protection
  const tagged=m.runners[next]
  tagged.freeze=hz
  tagged.speed=0
  tagged.dash=false
}

export function step(m:Match,inputs:Input[]){
  if(m.tick>=m.limit)return
  if(m.tick<0){m.tick++;return}
  let canTag=false
  for(let i=0;i<m.runners.length;i++){
    const active=advancePlayer(m,i,inputs[i]??stand)
    if(i===m.it)canTag=active
  }
  if(m.previous>=0&&distance(m.runners[m.it],m.runners[m.previous])>touchRadius+6)m.previous=-1
  if(m.lock>0)m.lock--
  if(!m.lock&&canTag)transfer(m)
  m.tick++
}
