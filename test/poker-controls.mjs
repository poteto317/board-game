import assert from 'node:assert/strict'

// Hold the first request locally, then reject it. No invitation or room
// should exist yet and all four field groups should unlock for retry.
export async function verifyPokerLock(p,op){
  const submit=p.locator(op==='create'?'.pk-setup .df-start':'.send-invite')
  const buttons=p.locator('.pk-form button')
  const before=await buttons.evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-pressed')))
  const sent=Promise.withResolvers(),release=Promise.withResolvers()
  await p.route('**/api/room',async route=>{
    sent.resolve(route.request().postDataJSON().op)
    await release.promise
    await route.fulfill({status:409,json:{error:'conflict',message:'テスト用の再選択'}})
  },{times:1})
  try{
    await submit.click()
    assert.equal(await sent.promise,op)
    assert.ok(await submit.isDisabled())
    assert.ok(await buttons.count()>=7)
    assert.equal(await p.locator('.pk-form button:enabled').count(),0,op)
  }finally{release.resolve()}
  await p.locator('.pk-form .pk-variants button:enabled').first().waitFor()
  assert.equal(await p.locator('.pk-form button:disabled').count(),0)
  assert.deepEqual(await buttons.evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-pressed'))),before)
  assert.ok(await submit.isEnabled())
}
