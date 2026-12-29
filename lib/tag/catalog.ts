export const hz=30, width=900, height=720, edge=32, radius=20
export const seconds=[30,60,90] as const
export type Point={x:number;y:number}
export type Wall=Point&{w:number;h:number}
export type Trap=Point&{kind:'pit'|'web';r:number}
export type Options={course:CourseId;seconds:typeof seconds[number]}

// Speed in course units per second, acceleration per second², turn in radians
// per second at full speed. Stamina is measured in ticks of sprinting.
function actor(name:string,trait:string,speed:number,accel:number,turn:number,seconds:number){
  return {name,trait,speed,accel,turn,stamina:Math.round(seconds*hz)}
}
export const actors={
  fox:actor('キツネ','初めてでも扱いやすい万能型',195,485,7.6,3.4),
  cheetah:actor('チーター','直線は最速。カーブの前で減速しよう',248,365,2.65,2.4),
  bison:actor('バイソン','出足は遅いが、勢いに乗ると速い',234,192,5.9,4.5),
  rabbit:actor('ウサギ','出足は最速。長い直線は苦手',168,990,9.3,2),
  tanuki:actor('タヌキ','小回りが得意。角で差をつけよう',196,625,12.8,2.9),
  wolf:actor('オオカミ','スタミナ抜群。長く走り続けられる',200,405,7,6.8)
}
export type ActorId=keyof typeof actors
export const actorIds=Object.keys(actors) as ActorId[]
export type Course={
  name:string;tip:string;best:ActorId[];walls:Wall[];traps:Trap[];starts:Point[]
}
function walls(...rects:[number,number,number,number][]):Wall[]{
  return rects.map(([x,y,w,h])=>({x,y,w,h}))
}
const pit=(x:number,y:number):Trap=>({kind:'pit',x,y,r:32})
const web=(x:number,y:number):Trap=>({kind:'web',x,y,r:35})
function corners(x:number,y:number){
  return [{x,y},{x:width-x,y:height-y},{x:width-x,y},{x,y:height-y}]
}
export const courses={
  meadow:{
    name:'風の牧場',tip:'長い直線で一気に加速。柵の切れ目の穴に注意。',best:['cheetah','bison'],
    starts:corners(102,103),
    walls:walls([174,195,251,63],[546,195,178,63],[176,462,178,63],[475,462,251,63]),
    traps:[pit(484,215),web(228,356),web(672,364),pit(416,505)]
  },
  woods:{
    name:'木かげの迷路',tip:'細かいカーブが連続。木の陰から来る鬼をかわそう。',best:['tanuki','rabbit'],
    starts:corners(98,98),
    walls:walls([158,172,136,70],[396,128,88,118],[590,178,138,68],[150,348,90,118],
      [344,388,138,78],[584,352,88,140],[150,466,104,70],[426,466,56,78],[672,420,76,72]),
    traps:[pit(295,392),web(195,296),pit(720,303),web(530,583)]
  },
  ruins:{
    name:'夕映えの遺跡',tip:'石柱の間で切り返し、中央の広場へ。出口の巣に注意。',best:['rabbit','fox'],
    starts:corners(100,86),
    walls:walls([168,162,92,116],[351,96,68,114],[516,189,92,90],[706,124,76,142],
      [118,454,76,142],[292,441,92,90],[481,510,68,114],[640,442,92,116]),
    traps:[web(93,345),pit(406,268),pit(494,452),web(807,375)]
  },
  coast:{
    name:'星あかりの海岸',tip:'長い外周で持久戦。内側の近道には落とし穴。',best:['wolf','bison'],
    starts:corners(98,98),
    walls:walls([182,180,196,76],[494,180,224,76],[182,256,76,60],[642,404,76,60],
      [182,464,224,76],[522,464,196,76],[390,330,120,60]),
    traps:[pit(435,215),web(230,386),pit(465,505),web(670,334)]
  }
} satisfies Record<string,Course>
export type CourseId=keyof typeof courses
export const courseIds=Object.keys(courses) as CourseId[]
export const defaults:Options={course:'meadow',seconds:60}
