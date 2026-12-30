import assert from 'node:assert/strict'

export const lobbyGames=Object.freeze([
  'リバーシ','チェス','五目並べ','囲碁','将棋','麻雀','大富豪','ポーカー','ジグソーパズル','エアホッケー','鬼ごっこ','スピード','神経衰弱','ビリヤード','ボウリング','UNO'
])

export function checkGameNames(names){
  assert.deepEqual([...names].sort(),[...lobbyGames].sort())
}

export async function assertLobbyGames(page){
  const names=await page.locator('.covers .game-card').evaluateAll(cards=>cards.map(card=>card.getAttribute('aria-label')))
  checkGameNames(names)
}
