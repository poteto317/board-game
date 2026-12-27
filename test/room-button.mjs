import assert from 'node:assert/strict'
import {bounds,browser,device} from './mahjong-browser-tools.mjs'

function appearance(button){
  return button.evaluate(el=>{
    const style=getComputedStyle(el)
    return {
      background:style.backgroundColor,
      image:style.backgroundImage,
      color:style.color,
      title:getComputedStyle(el.querySelector('b')).color,
      description:getComputedStyle(el.querySelector('small')).color,
      icon:getComputedStyle(el.querySelector('svg')).color,
    }
  })
}

try{
  for(const [width,height] of [[320,690],[1366,890]]){
    const page=await device(width,height)
    const room=page.getByRole('button',{name:/^部屋をつくる/})
    const shared=page.getByRole('button',{name:/^1台で遊ぶ/})
    for(const game of ['reversi','chess','gomoku','go','shogi','mahjong']){
      await page.locator('.game-card.'+game).click()
      await room.waitFor()
      await page.mouse.move(1,1)
      const tag=game+' '+width+'px'
      assert.deepEqual(await appearance(room),await appearance(shared),tag)
      assert.equal(await room.getAttribute('aria-pressed'),null,tag)
      await bounds(page,tag)
      await page.keyboard.press('Escape')
      await room.waitFor({state:'detached'})
    }
    await page.context().close()
  }
  console.log('Room button matches shared play in all six games at mobile and desktop widths')
}finally{
  await browser.close()
}
