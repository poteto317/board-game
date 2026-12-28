// Allow touch, navigation and repaints during local simulations. Closing
// the originating screen cancels future slices, including their callbacks.
export function schedule<T>(work:Generator<void,T>,done:(value:T)=>void,fail:()=>void){
  let timer=window.setTimeout(run,0)
  function run(){
    const until=performance.now()+8
    do{
      let part:IteratorResult<void,T>
      try{part=work.next()}catch{fail();return}
      if(part.done){done(part.value);return}
    }while(performance.now()<until)
    timer=window.setTimeout(run,0)
  }
  return ()=>window.clearTimeout(timer)
}
