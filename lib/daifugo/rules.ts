function entry(category:string,title:string,body:string,alias=''){
  return {category,title,body,alias}
}

export const catalog={
  joker:entry('配り方と順番','ジョーカー','最強のジョーカーを1枚加えます。'),
  double:entry('配り方と順番','ジョーカー2枚','もう1枚加えます。2枚だけで最強のペアにもなります。'),
  blind:entry('配り方と順番','ブラインド','全員が同じ枚数になるよう、余りの札を伏せておきます。'),
  diamond:entry('配り方と順番','ダイヤの3から','初回は♦3を持つ人が親です。伏せ札にあれば通常の親から。'),
  club:entry('配り方と順番','クラブの3から','初回は♣3を持つ人が親です。伏せ札にあれば通常の親から。'),
  force3:entry('配り方と順番','最初の3は必須','初回に指定した3があれば、最初の手に必ず含めます。'),
  poor:entry('配り方と順番','大貧民から','次のゲームは前回最下位の人から始めます。'),
  rich:entry('配り方と順番','大富豪から','次のゲームは前回1位の人から始めます。'),
  rejoin:entry('配り方と順番','パス後の復帰','パスしても別の人が出せば、もう一度参加できます。','パス戻り 再参加'),
  clear:entry('配り方と順番','上がり流し','出した人が上がると、すぐ場が流れます。'),
  tribute:entry('階級と交換','大富豪の交換','大富豪が選ぶ2枚と、大貧民の強い2枚を交換します。','献上 税金'),
  inner:entry('階級と交換','富豪の交換','4人以上で、富豪が選ぶ1枚と貧民の最強札を交換します。'),
  protect:entry('階級と交換','ジョーカー交換免除','献上する側はジョーカーを最後まで残します。'),
  upheaval:entry('階級と交換','天変地異','交換前に大貧民の手札が3〜10だけなら、大富豪と全て交換。通常の2枚交換はしません。'),
  fall:entry('階級と交換','都落ち','大富豪が1位を逃したら、そこで退場して最下位側へ。反則・投了の人よりは上です。'),
  overthrow:entry('階級と交換','下剋上','前回の大貧民が最初に上がると、前の順位が逆転して決着します。','下克上'),
  mono:entry('階級と交換','モノポリー','配られた札に3から2まで13種類の数字がそろうと、交換前に上がります。'),
  heaven:entry('階級と交換','天和','配られた札がすべて数字ごとに2枚ずつなら、交換前に上がります。ジョーカーは使えません。','テンホー'),
  wild:entry('出し方','ジョーカーの代用','同じ数字の組に足せます。4枚に足して5枚以上にもできます。','ワイルド'),
  stairs:entry('出し方','階段','同じマークの連続した3枚以上。相手も同じ長さの階段で、弱い端を比べます。','連番 シークエンス'),
  wildRun:entry('出し方','階段のジョーカー','階段の足りない数字にジョーカーを使えます。'),
  wrap:entry('出し方','2と3をつなぐ','階段でA・2・3のように一周できます。通常は先頭、強さが逆なら末尾の数字を基準に比べます。'),
  run8:entry('出し方','階段でも8切り','階段に8があれば場が流れます。'),
  runFx:entry('出し方','階段の数字効果','階段の中の数字でも、8切り以外の個々の数字の効果が働きます。'),
  wildFx:entry('出し方','代用札も効果発動','ジョーカーも、代用した数字の効果の枚数に含めます。実札指定の技は除きます。'),
  emperor:entry('出し方','エンペラー','4種類のマークを1枚ずつ使った連番4枚。実札のみ。同じ形で返します。'),
  skipRun:entry('出し方','飛び連番革命','同じマークの等間隔の数字を4枚以上で革命。2以上の同じ間隔・枚数で返します。'),
  cross:entry('出し方','サザンクロス','空の場で実札の3・3・9・6をまとめて出すと革命し、場を流します。','3396'),
  suit:entry('縛り','マーク縛り','マークの組が2回続いたら、流れるまで同じ組で出します。','スートしばり 絵柄縛り'),
  partial:entry('縛り','片縛り','複数枚の組で共通したマークだけは、以後も必ず含めます。','片しばり'),
  color:entry('縛り','色縛り','同じ赤黒の枚数が続いたら、流れるまで合わせます。','色しばり'),
  step:entry('縛り','数字縛り','強さが1つずつ続いたら、次も1つ強い数字だけ出せます。','数しばり 階段縛り'),
  strict:entry('縛り','激縛り','同じマークの組で強さが1つ続いた時だけ、マークと数字を同時に縛ります。','激しば げきしば'),
  line:entry('縛り','山手線','強さが2つ離れて続いたら、次も2つ強い数字に限定します。','飛び縛り'),
  fiveLock:entry('縛り','5縛り','5を出すと、その手と同じマークの組だけ出せます。'),
  unlock:entry('縛り','ロックピック','縛られた場に同じ枚数の6を、強さや縛りを無視して出すと縛りを解除します。','6解除'),
  milk:entry('縛り','ホットミルク','単独の3に9を重ねると、流れるまで赤い札に限ります。'),
  breakLock:entry('縛り','ジョーカーで縛り解除','ジョーカーを含む手は縛りを無視し、すべての縛りを解除します。'),
  rev:entry('革命','革命','同じ数字を4枚以上出すと強さが逆転します。もう一度で元に戻ります。','革命返し'),
  runRev:entry('革命','階段革命','4枚以上の階段で革命します。'),
  empRev:entry('革命','エンペラー革命','エンペラーで革命します。'),
  noReturn:entry('革命','革命返し禁止','一度革命が起きると次のゲームまで別の革命は起きません。'),
  chooseRev:entry('革命','革命選択','革命が起きる手を出すとき、革命するか選べます。サザンクロスと融合は辞退しても場を流します。'),
  weakJoker:entry('革命','革命時ジョーカー最弱','革命中はジョーカーだけの手が最弱になります。'),
  jokerRev:entry('革命','ジョーカー革命','ジョーカー2枚だけのペアで革命します。'),
  omen:entry('革命','オーメン','6をちょうど3枚出すと革命します。','666'),
  sevenRev:entry('革命','ナナサン革命','7をちょうど3枚出すと革命します。','777革命'),
  coup:entry('革命','クーデター','9をちょうど3枚出すと革命します。','999革命'),
  church:entry('革命','宗教革命','Kを3枚出すとAが最弱、Kが最強の順になり、次のゲームまで革命できません。','王様革命'),
  great:entry('革命','大革命','実札の2を4枚出すと革命し、手札が残っていても上がります。'),
  super:entry('革命','超革命','同数5枚以上で革命し、以後の革命を封じます。'),
  absolute:entry('革命','絶対革命','同数5枚以上の数字を最強に、1つ下を次の強さにして革命を封じます。'),
  nuclear:entry('革命','核爆弾','同数6枚で革命し、以後の革命を封じます。'),
  fusion:entry('革命','融合革命','場の同数組を手札でちょうど4枚に補うと、革命して場を流します。'),
  missile:entry('革命','テポドン','同数の実札4枚とジョーカー2枚を出すと、直ちに上がります。'),
  spade:entry('3・4・5・6','スペ3返し','単独のジョーカーに♠3を出して場を流します。','スペードの3 スペード返し'),
  spade2:entry('3・4・5・6','スペ2返し','革命中は単独のジョーカーに♠2を出して場を流します。スペ3返しより優先。'),
  storm:entry('3・4・5・6','砂嵐','実札の3を3枚なら、どんな場にも自分の番に出して流せます。','333返し'),
  assassin:entry('3・4・5・6','暗殺','単独の2に3を出して場を流せます。強さが逆なら3に2で返します。','不意討ち'),
  salvage:entry('3・4・5・6','サルベージ','3を出した人は、場が流れたときに公開捨て札を1枚拾えます。'),
  zombie:entry('3・4・5・6','ゾンビ','3を3枚出すと、公開捨て札1枚を選んで相手1人に渡せます。'),
  fourStop:entry('3・4・5・6','4止め','8切りに対して8の倍の枚数の実札4を出すと、代わりに自分が親になります。','八切り返し'),
  fourCut:entry('3・4・5・6','4切り','4を出すと場が流れます。'),
  raise:entry('3・4・5・6','死者蘇生','4の枚数まで、公開捨て札を選んで手札に戻せます。','4拾い'),
  death:entry('3・4・5・6','DEATH','4を3枚出すと、自分以外の全員が一番強い札を1枚捨てます。','デス 444'),
  thief:entry('3・4・5・6','シーフ','4を3枚出すと、次の人から一番強い札をもらいます。大貧民なら2枚。','泥棒'),
  doom:entry('3・4・5・6','死の宣告','実札の4を4枚出すと、相手1人を選んで最下位側にします。'),
  five:entry('3・4・5・6','5飛ばし','5の枚数ぶん、次の人の番を飛ばします。','5スキップ 5飛び'),
  sixBack:entry('3・4・5・6','6戻し','11バックの一時反転を6で元に戻します。'),
  sixCut:entry('3・4・5・6','革命中の6切り','強さが逆のとき、6を出すと場が流れます。'),
  neck:entry('3・4・5・6','ろくろ首','6を2枚出すと場が流れます。','66 ろくろく首'),
  satan:entry('3・4・5・6','サタン','6を3枚出すと、公開捨て札を1枚拾えます。','666'),
  banFace:entry('3・4・5・6','2桁封じ','6を出すと場が流れるまでJ・Q・Kを含む手を出せません。','絵札封じ'),
  give:entry('7・8・9・10','7渡し','7の枚数ぶん、手札を選んで次の人に渡します。','七渡し 7わたし 7送り'),
  sevenTrash:entry('7・8・9・10','7付け','7の枚数ぶん、余分に札を選んで捨てます。','7捨て'),
  sevenCounter:entry('7・8・9・10','7カウンター','8切りに♦7を差し込むと、8を場に残したまま、手番指定とスキップを取り消して8を出した次の人から続けます。'),
  black7:entry('7・8・9・10','黒7','♠7か♣7を出すと、公開捨て札1枚を選んで相手1人に渡せます。'),
  sevenCut:entry('7・8・9・10','革命中の7切り','強さが逆のとき、7を出すと場が流れます。'),
  lucky:entry('7・8・9・10','ラッキーセブン','実札の7を3枚出すと、手札が残っていても上がります。','777'),
  cut:entry('7・8・9・10','8切り','8を出すと場が流れ、続けて自分から出せます。階段は別設定です。','八切り やぎり 8流し はちぎり'),
  noCut:entry('7・8・9・10','革命中の8切り無効','強さが逆のとき、8切りは起きません。'),
  nine:entry('7・8・9・10','9リバース','9を出すと、進む方向が逆になります。','9逆回り'),
  ambulance:entry('7・8・9・10','救急車','9を2枚出すと場が流れます。','99車 きゅうきゅうしゃ'),
  quick:entry('7・8・9・10','9クイック','9を出したあと、自分でもう一度その場に重ねられます。パスなら次の人へ。'),
  pickup:entry('7・8・9・10','9拾い','9の枚数まで、公開捨て札を選んで手札に戻せます。'),
  wall:entry('7・8・9・10','9の鉄壁','9の手とマークが同じ組に限り、その後は場が流れるまで数字効果を封じます。','ズルカルナイン'),
  galaxy:entry('7・8・9・10','銀河鉄道','9を3枚出すと、手札2枚と公開捨て札2枚を選んで交換できます。','999'),
  trash:entry('7・8・9・10','10捨て','10の枚数ぶん、手札を選んで捨てます。','十捨て 10すて 10消し'),
  tenSkip:entry('7・8・9・10','10飛び','10の枚数ぶん、次の人の番を飛ばします。','10スキップ'),
  point:entry('7・8・9・10','究極点','10を出すと、次に出す人を選べます。自分に重ねることもできます。'),
  jack:entry('J・Q・K・A・2','11バック','Jを出すたび、場が流れるまで数字の強さが逆になります。','イレブンバック Jバック ジャックバック'),
  bomb:entry('J・Q・K・A・2','Qボンバー','Qの枚数ぶん数字を指定し、全員がその数字の札をすべて捨てます。','12ボンバー クイーンボンバー'),
  bombJ:entry('J・Q・K・A・2','ジョーカーも爆破','Qボンバーでジョーカーも指定できます。'),
  queen:entry('J・Q・K・A・2','Qリバース','Qを出すと、進む方向が逆になります。','12リバース'),
  mary:entry('J・Q・K・A・2','ブラッディ・メアリー','Qを3枚出すと、自分以外の全員が強い札から2枚捨てます。'),
  kingSkip:entry('J・Q・K・A・2','K飛び','Kの枚数ぶん、次の人の番を飛ばします。','13飛び Kスキップ'),
  king:entry('J・Q・K・A・2','Kリバース','Kを出すと、進む方向が逆になります。','13リバース'),
  ace:entry('J・Q・K・A・2','次期エース','Aを出すと、次に場が流れたときの親になります。後から出たAが優先です。'),
  tax:entry('J・Q・K・A・2','A税収','Aを出す直前の場札から、1枚を選んで手札に加えられます。','エース税収'),
  tyrant:entry('J・Q・K・A・2','暴君','2を出すと、ほかの全員が公開捨て札から無作為に1枚ずつ拾います。足りなければ起きません。'),
  odd:entry('J・Q・K・A・2','リバースは奇数枚だけ','9・Q・Kの逆回りは、それぞれ奇数枚のときだけ起きます。'),
  once:entry('J・Q・K・A・2','飛ばすのは1人','5・10・Kをまとめて出しても、1人しか飛ばしません。'),
  fTop:entry('反則上がり','最強数字で上がれない','最後の手に2があると反則。強さが逆なら3が対象です。特殊な強さではその最強数字です。','2上がり 3上がり 禁止'),
  fJoker:entry('反則上がり','ジョーカー上がり禁止','最後の手にジョーカーを含むと反則です。'),
  f8:entry('反則上がり','8切り上がり禁止','最後の手で8切りを起こすと反則です。'),
  fSpade:entry('反則上がり','スペ3単独上がり禁止','最後の手が♠3の1枚だけなら反則です。'),
  fCounter:entry('反則上がり','スペ3返し上がり禁止','スペ3返しで上がると反則です。'),
  fJack:entry('反則上がり','11バック上がり禁止','最後の手で11バックを起こすと反則です。'),
  fGive:entry('反則上がり','7渡し上がり禁止','7渡しの手か、渡した札で上がると反則です。'),
  fTrash:entry('反則上がり','10捨て上がり禁止','10捨ての手か、捨てた札で上がると反則です。'),
  fRev:entry('反則上がり','革命上がり禁止','最後の手で革命を起こすと反則です。'),
  fRun:entry('反則上がり','階段上がり禁止','最後の手が階段なら反則です。'),
  fMany:entry('反則上がり','複数枚上がり禁止','最後に2枚以上まとめて出すと反則です。'),
  fBomb:entry('反則上がり','Qボンバー上がり禁止','Qボンバーの手か、自分の爆破で上がると反則です。'),
}
export type Rule=keyof typeof catalog
export type Rules=Rule[]
export const ids=Object.keys(catalog) as Rule[]
export const categories=[...new Set(ids.map(k=>catalog[k].category))]
export const ruleName=(id:Rule)=>catalog[id].title

// Each row lists required groups. Any one switch in a group satisfies it.
const required:Partial<Record<Rule,Rules[]>>={
  double:[['joker']],
  force3:[['diamond','club']],
  protect:[['joker']],
  wild:[['joker']],
  wildRun:[['stairs'],['joker']],
  wrap:[['stairs']],
  run8:[['stairs'],['cut']],
  runFx:[['stairs']],
  wildFx:[['joker']],
  breakLock:[['joker']],
  runRev:[['stairs']],
  empRev:[['emperor']],
  weakJoker:[['joker']],
  jokerRev:[['double']],
  super:[['wild']],
  absolute:[['wild']],
  nuclear:[['wild'],['double']],
  missile:[['wild'],['double']],
  spade:[['joker']],
  spade2:[['joker']],
  fourStop:[['cut']],
  sixBack:[['jack']],
  sevenCounter:[['cut']],
  noCut:[['cut']],
  bombJ:[['bomb'],['joker']],
  odd:[['nine','queen','king']],
  once:[['five','tenSkip','kingSkip']],
  fJoker:[['joker']],
  f8:[['cut']],
  fCounter:[['spade']],
  fJack:[['jack']],
  fGive:[['give']],
  fTrash:[['trash']],
  fRun:[['stairs']],
  fBomb:[['bomb']],
}
const exclusive:Rules[]=[['diamond','club'],['poor','rich'],['super','absolute']]
const satisfied=(r:Set<Rule>,id:Rule)=>required[id]?.every(group=>group.some(k=>r.has(k)))??true

const extraChoices:Rules=['doom','give','sevenTrash','trash','bomb','zombie','black7','satan','raise','pickup','galaxy','tax','point','salvage']
export function description(id:Rule){
  return catalog[id].body+(extraChoices.includes(id)?'出し切りや即上がりでは追加の選択を省きます。':'')
}
export function cutName(id:Rule){
  return id==='fusion'?'融合':ruleName(id)
}
export function effectNames({effects,instant,rev}:{effects:Rules;instant?:Rule;rev?:Rule},out:boolean){
  const skip=instant?'（即上がりで省略）':out?'（出し切りで省略）':''
  return effects.map(id=>{
    if(!rev&&(id==='skipRun'||id==='cross'||id==='fusion')){
      return id==='skipRun'?'飛び連番（革命なし）':cutName(id)+'（革命なし・場流し）'
    }
    return ruleName(id)+(extraChoices.includes(id)?skip:'')
  }).join('・')
}

export function validRules(value:unknown):value is Rules{
  if(!Array.isArray(value)||value.length>ids.length)return false
  const keys=new Set<Rule>(value)
  for(const k of keys)if(!ids.includes(k)||!satisfied(keys,k))return false
  return keys.size===value.length&&exclusive.every(g=>g.filter(k=>keys.has(k)).length<2)
}

export function toggle(r:Rules,id:Rule,on:boolean):Rules{
  const keys=new Set(r)
  function enable(key:Rule){
    for(const g of exclusive)if(g.includes(key))for(const k of g)keys.delete(k)
    for(const options of required[key]??[])if(!options.some(k=>keys.has(k)))enable(options[0])
    keys.add(key)
  }
  if(on)enable(id)
  else keys.delete(id)
  // Resolve dependent switches after the full change, including a swap of
  // alternatives (e.g. the required first card changes from ♦3 to ♣3).
  let size
  do{
    size=keys.size
    for(const k of keys)if(!satisfied(keys,k))keys.delete(k)
  }while(size!==keys.size)
  return ids.filter(k=>keys.has(k))
}

const standard:Rules=['joker','diamond','poor','tribute','inner','fall','wild','stairs','wildRun','suit','rev','spade','cut','fTop','fJoker','f8','fSpade']
export const presets:Record<'simple'|'standard'|'party',Rules>={
  simple:[],standard,
  party:[...standard,'double','run8','runRev','five','give','nine','trash','jack','bomb','sixBack','ambulance','coup']
}
export const presetNames={simple:'シンプル',standard:'定番',party:'にぎやか'}
export function presetTitle(r:Rules){
  for(const key of Object.keys(presets) as (keyof typeof presets)[]){
    const p=presets[key]
    if(p.length===r.length&&r.every(k=>p.includes(k)))return presetNames[key]
  }
  return 'カスタム'
}
export function relation(id:Rule){
  const base=required[id]?.map(g=>g.map(ruleName).join(' または ')).join('、')
  const other=exclusive.find(g=>g.includes(id))?.find(k=>k!==id)
  return [base&&base+' が必要です',other&&ruleName(other)+'とは同時に使えません'].filter(Boolean).join(' ／ ')
}
function normalize(s:string){
  return s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96)).replace(/しばり/g,'縛り').replace(/\s/g,'')
}
export function matching(query:string){
  const q=normalize(query)
  return ids.filter(k=>{
    const {title,alias}=catalog[k]
    return normalize(title+' '+alias).includes(q)
  })
}
