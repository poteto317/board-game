import assert from 'node:assert/strict'
import {parts,spokenLine} from '../lib/places.ts'

// Inspect the actual rendered centres rather than relying on grid order.
// Chess and shogi reverse the board when the human plays second.
export async function checkPlaces(page,scope,text,pins,probe=true){
  const root=page.locator(scope)
  const state=await root.evaluate(el=>{
    const painted=Array.from(el.querySelectorAll('.board-spots [data-spot]'),g=>{
      const idx=g.dataset.spot
      const at=el.querySelector('.cell[data-idx="'+idx+'"]').getBoundingClientRect()
      const point=new DOMPoint(0,0).matrixTransform(g.getScreenCTM())
      return {idx:Number(idx),shape:g.dataset.shape,
        delta:Math.hypot(point.x-at.left-at.width/2,point.y-at.top-at.height/2)}
    })
    const keys=Array.from(el.querySelectorAll('button.point-key'),b=>({idx:Number(b.dataset.point),shape:b.dataset.shape}))
    return {painted,keys}
  })
  const {painted,keys}=state
  assert.equal(new Set(painted.map(s=>s.idx)).size,painted.length)
  if(pins)assert.deepEqual(painted.map(({idx,shape})=>[idx,shape]),[...pins.values()].map(v=>[v.index,v.shape]))
  for(const s of painted)assert.ok(s.delta<2,'Misplaced '+scope+' '+s.idx+' by '+s.delta+'px')
  for(const k of keys)assert.ok(painted.some(s=>s.idx===k.idx&&s.shape===k.shape),'No matching symbol for '+k.idx)
  assert.doesNotMatch(await root.locator(text).innerText(),/[A-Za-z][0-9]+|[1-9][一二三四五六七八九]/u)
  const overlay=root.locator('.board-spots')
  if(!probe||!keys.length)return
  assert.equal(await overlay.getAttribute('data-focus'),null)
  for(const idx of new Set(keys.map(k=>k.idx))){
    const btn=root.locator('button[data-point="'+idx+'"]').first()
    await btn.click()
    assert.equal(await btn.getAttribute('aria-pressed'),'true')
    assert.equal(await overlay.getAttribute('data-focus'),String(idx))
    const selected=await overlay.locator('[data-spot="'+idx+'"]>circle').boundingBox()
    const cell=await root.locator('.cell[data-idx="'+idx+'"]').boundingBox()
    const visible=await overlay.evaluate(el=>{
      const rect=el.querySelector('[data-spot] > circle').getBoundingClientRect()
      const dialog=el.closest('dialog')
      const header=dialog?.querySelector('.modal-head')
      return rect.top>=(header?.getBoundingClientRect().bottom??0)-1&&
        rect.bottom<=(dialog?.getBoundingClientRect().bottom??innerHeight)+1
    })
    assert.ok(visible,'The selected location must be on screen above the explanation or below the hint')
    assert.ok(Math.hypot(selected.x+selected.width/2-cell.x-cell.width/2,selected.y+selected.height/2-cell.y-cell.height/2)<2)
    assert.equal(await root.locator('button.point-key[aria-pressed=true]:not([data-point="'+idx+'"])').count(),0)
  }
  const highlighted=root.locator('button.point-key[aria-pressed=true]').first()
  await highlighted.click()
  assert.equal(await overlay.getAttribute('data-focus'),null)
  assert.equal(await root.locator('button.point-key[aria-pressed=true]').count(),0)
}

export async function checkReason(page,pos,hint,scope='main.match'){
  // The prose must survive replacing each coordinate with an actual button.
  const expected=parts(pos,spokenLine(pos,hint.reason)).map(t=>typeof t==='string'?t:'['+t+']').join('')
  const actual=await page.locator(scope+' .hint-reason').evaluate(el=>Array.from(el.childNodes,node=>
    node.nodeName==='BUTTON'?'['+node.dataset.point+']':node.textContent).join(''))
  assert.ok(actual.endsWith(expected),JSON.stringify([expected,actual]))
}
