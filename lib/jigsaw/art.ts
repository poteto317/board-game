export const subjects=[
  {id:'reef',name:'サンゴの海',scene:'光のカーテンが差すサンゴ礁とカラフルな熱帯魚'},
  {id:'forest',name:'森の動物',scene:'木の実やキノコがいっぱいの秋の森で遊ぶリスとうさぎ'},
  {id:'sky',name:'空の旅',scene:'雲の上に浮かぶ花畑の島と虹色の気球'},
  {id:'town',name:'港町',scene:'ヨットが並ぶ入江と石畳の坂にカラフルな家が連なる港町'},
  {id:'garden',name:'花と子猫',scene:'花で彩られた温室と鉢植えの陰から顔を出す子猫'},
  {id:'train',name:'山の鉄道',scene:'雪山とエメラルド色の湖を背に鉄橋を渡る小さな汽車'}
] as const
export const styles=[
  {id:'paint',name:'水彩画'},{id:'paper',name:'切り絵'},{id:'book',name:'絵本風'}
] as const

export function promptFor(subject:string,style:string){
  const s=subjects.find(item=>item.id===subject)
  const a=styles.find(item=>item.id===style)
  if(!s||!a)throw new RangeError('お題と画風を選び直してください')
  return '家族で楽しむジグソーパズル用に、正方形のオリジナルイラストを1枚描いてください。'+
    'お題は「'+s.scene+'」。画風は'+a.name+'。'+
    '明るく穏やかな雰囲気で、四隅まで色や形の異なる見どころを配置し、毎回新しい構図にしてください。'+
    '文字、ロゴ、人物、既存のキャラクター、怖い表現、枠やピースの切れ目は描かないでください。'
}
