declare module '@kobalab/majiang-core' {
  interface Rules { [key:string]:unknown }
  class Shoupai {
    constructor(tiles?:string[])
    _fulou:string[]
    _zimo:string|null
    _lizhi:boolean
    readonly menqian:boolean
    clone():Shoupai
    zimo(tile:string):Shoupai
    dapai(tile:string):Shoupai
    fulou(meld:string):Shoupai
    gang(meld:string):Shoupai
    toString():string
  }
  type Game={
    get_dapai(rules:Rules,hand:Shoupai):string[]|null
    get_chi_mianzi(rules:Rules,hand:Shoupai,tile:string,left:number):string[]|null
    get_peng_mianzi(rules:Rules,hand:Shoupai,tile:string,left:number):string[]|null
    get_gang_mianzi(rules:Rules,hand:Shoupai,tile:string|null,left:number,kans:number):string[]|null
    allow_lizhi(rules:Rules,hand:Shoupai,tile:null,left:number,points:number):string[]|false
    allow_pingju(rules:Rules,hand:Shoupai,first:boolean):boolean
  }
  type Util={
    xiangting(hand:Shoupai):number
    tingpai(hand:Shoupai):string[]|null
    hule_mianzi(hand:Shoupai,ron:string|null):string[][]
    hule_param(args:Record<string,unknown>):unknown
    hule(hand:Shoupai,ron:string|null,param:unknown):{
      hupai?:{name:string;fanshu:number|string}[]
      fanshu?:number
      damanguan?:number
      fu?:number
      defen:number
      fenpei:number[]
    }|undefined
  }
  const core:{rule:(settings?:Rules)=>Rules;Shoupai:typeof Shoupai;Game:Game;Util:Util}
  export default core
}
