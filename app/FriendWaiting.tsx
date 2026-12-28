import {House,LoaderCircle,UsersRound} from 'lucide-react'
import {variants} from '../lib/poker/model'
import {titles} from '../lib/game'
import {Person} from './FriendControls'
import {Art} from './Pieces'
import {Notice} from './Match'
import type {Table} from './useFriends'

export function FriendWaiting({t}:{t:Table}){
  const {game,invitation}=t.online!
  const who=invitation!.to
  return <main className="friend-wait">
    <section>
      <Art kind={game.kind}/>
      <div className="friend-wait-body">
        <span className="friend-eyebrow"><UsersRound size={19}/>フレンド対戦</span>
        <h1>{titles[game.kind]}{t.pk.live&&'・'+variants[t.pk.live.options.variant]}{'go' in game&&game.go&&' '+game.go.n+'路'}</h1>
        <Person player={who}/>
        <p role="status"><LoaderCircle size={19} className="spin"/>{t.offline?'再接続しています…':'招待を送りました。参加を待っています'}</p>
        <p>相手が「参加する」を押すと対局が始まります。ホームに戻っても、フレンド一覧から再開できます。</p>
        {t.df.live&&<button className="link" onClick={()=>t.show('df-rules')}>ローカルルールを確認</button>}
        <Notice text={t.error}/>
        <button className="primary" onClick={t.home} disabled={t.busy}><House size={19}/>ホームに戻る</button>
        <button className="link cancel-room" disabled={t.busy} onClick={()=>t.pk.live?t.submitPoker('cancel'):t.df.live?t.submitDaifugo('cancel'):t.mj.live?t.submitMahjong('cancel'):t.submit('cancel')}>招待を取り消す</button>
      </div>
    </section>
  </main>
}
