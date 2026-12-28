import {styles,subjects} from '../../lib/jigsaw/art'
import type {Design} from '../../lib/jigsaw/album'

type Props={value:Design,change:(design:Design)=>void,disabled?:boolean}
export function Options({value,change,disabled=false}:Props){
  return <>
    <h3>お題</h3>
    <div className="jig-options">
      {subjects.map(item=><button key={item.id} disabled={disabled} aria-pressed={value.subject===item.id}
        onClick={()=>change({...value,subject:item.id})}>{item.name}</button>)}
    </div>
    <h3>画風</h3>
    <div className="jig-options">
      {styles.map(item=><button key={item.id} disabled={disabled} aria-pressed={value.style===item.id}
        onClick={()=>change({...value,style:item.id})}>{item.name}</button>)}
    </div>
  </>
}
