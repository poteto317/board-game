import assert from 'node:assert/strict'
import {bounds,browser,device} from './mahjong-browser-tools.mjs'

function appearance(button){
  return button.evaluate(el=>{
    const style=getComputedStyle(el)
    const icon=getComputedStyle(el.querySelector('svg'))
    const text=selector=>{
      const s=getComputedStyle(el.querySelector(selector))
      return [s.color,s.fontSize,s.fontWeight,s.lineHeight,s.marginTop]
    }
    return {
      background:style.backgroundColor,
      image:style.backgroundImage,
      color:style.color,
      border:style.border,
      shadow:style.boxShadow,
      radius:style.borderRadius,
      padding:style.padding,
      gap:style.gap,
      align:[style.alignItems,style.justifyContent,style.textAlign],
      size:[el.offsetWidth,el.offsetHeight],
      title:text('b'),
      description:text('small'),
      icon:[icon.color,icon.width,icon.height,icon.strokeWidth],
    }
  })
}

try{
  for(const [width,height] of [[320,690],[390,844],[1366,890]]){
    const page=await device(width,height)
    const choices=page.locator('.modes')
    const option=name=>choices.getByRole('button',{name:new RegExp('^'+name)})
    for(const game of ['reversi','chess','gomoku','go','shogi','mahjong','daifugo','poker']){
      await page.locator('.game-card.'+game).click()
      await choices.waitFor()
      await page.mouse.move(1,1)
      const expected=await appearance(option('1台で遊ぶ'))
      for(const name of ['CPUと対戦','解説付き練習','フレンドを招待','部屋をつくる','1台で遊ぶ']){
        const button=option(name)
        const tag=game+' '+width+'px '+name
        assert.deepEqual(await appearance(button),expected,tag)
        assert.equal(await button.getAttribute('aria-pressed'),null,tag)
      }
      await bounds(page,game+' '+width+'px')
      await page.keyboard.press('Escape')
      await choices.waitFor({state:'detached'})
    }
    await page.context().close()
  }
  console.log('Five play options match in all eight games at 320, 390 and 1366px')
}finally{
  await browser.close()
}
