# UNO の設計

[カード #46](https://scrum-board-ajs5phscdq-an.a.run.app/items/46?project=25) の目的は、ホームから選んで、ほかのゲームと同じようにすぐ遊べるクラシック **UNO**（108枚・2〜4人）を追加すること。ゲストでも開始できる。

## 対象外（作らないもの）

- ドローカードの重ね出し（スタッキング）、ワイルドドロー4のチャレンジ／ブラフ判定、7-0 やジャンプインなどのローカルルール、解説付き練習（`coach`）、棋譜再生・弱点分析・次の一手・今日の練習、手番制限時間、公開サイトへのデプロイ。

## 参照する知見

- `L-8500`: 通信中の端末に他人の判断を代行させず、サーバーが `UnoView`（本人の手札と公開情報のみ）で CPU を進める。他席の手札・山札・他席の `pendingDraw`・秘匿された引いた札の ID/色を応答や公開ログに一切含めない。
- `L-8555`: 成績の保存と再試行を部屋や再戦の寿命から切り離し、保存先ごと（成績は `SaveStatus`、復帰先は `SeatNotice`）の確定・未送信・競合を分離表示する。3〜4人オンラインの途中投了席（`retired[seat]`）も含めて保存完了まで復帰先を保護する。
- `L-8562`: 決着が確定した後は演出中や結果表示中でも確認なしで退出できる（ローカル・オンライン共通）。ただし通信処理中（`busy`）は退出操作を抑止する。
- `L-416`: React のリストの `key` には表示文言・`aria-label`・配列添字・状態フラグを使わず、不変の識別子（カード ID `0..107`、席番号 `0..3`、ログ連番など）を使う。大富豪のような `ply` ごとの `<Controls key=...>` 再マウントや文言 `key` は持ち込まず、更新後もフォーカスを維持する。
- `L-665`: 描画ごとに作り直されるオブジェクト・配列・コールバックを `useMemo` の依存に渡さない（合法手や手札ソートの計算は `UnoView` や不変参照を単位にメモ化する）。
- `L-187`: 優先順位や防御ガードが同時に成り立つ入力で単体テストを置き、各分岐を1か所壊したら狙ったテストが落ちる変異確認を行う。
- `L-035`: 各カードは配列添字ではなく不変の整数 ID (`0..107`) で識別する。
- `L-037`: 非同期応答・CPU タイマー・投了確認ダイアログは開始時の世代 / 卓 ID / 席 / 版 / 手数と一致する場合だけ有効とし、ずれたら破棄・自動閉鎖する。
- `L-040`: 古い定期照会の応答が新しい状態を巻き戻さない。
- `L-108` / `L-580`: ローカル CPU タイマーの共通停止条件を「`panel` 表示中・`blocked`（`locked || confirmFriends`）・`document.hidden`」とし、停止時に残り待機時間を保持して再開時は続きから進める。解除時はタイマー参照を `null` へ戻し、`await` 後の再予約前にも世代チェックを行う。オンラインの `op: 'tick'` 進行はローカルの一時停止と分離する。
- `L-1344`: 送信応答だけが失われたとき、二重適用せず先行照会を無効化して最新盤面を読み直し、`table`/`round`/`ply` を照合して反映を確かめる。同一結果で他席の再戦投票だけが増えた競合のみ `canRenewVote` で再送を許す。

## 進め方の比較と段階分割

1. **採用: `lib/cardRoom.ts` を使う2〜4人カード卓（識別キー `un: 1`）。** 大富豪・ポーカーと共通の参加認可・版確認・待機室閉鎖・フレンド再戦保護を利用でき、サーバーが `op: 'tick'` で CPU 席を1手ずつ進めるため `L-8500` を満たしやすい。
2. `lib/tableRoom.ts` を使う2人専用卓。3〜4人対戦や空き席への CPU 補充に対応できない。
3. リアルタイム同期（スピード・エアホッケー方式）。手番制のカードゲームには不要な複雑さになる。

実装プラン（単一プラン・4段階）では次の順に区切ってテストを通しながら進める。
1. コア（`lib/uno/{cards,game,cpu,lesson}.ts`）と単体テスト
2. 成績・部屋・復帰（`lib/uno/{result,records,room}.ts` と `lib/` 配線）と API・記録テスト
3. UI・画面配線（`app/uno/*`、`app/` 配線、`app/results.css` 16枠化、既存テスト期待値更新）
4. ブラウザテスト（Chrome / WebKit）・オフライン/PC単体版/Android APK 配布物更新・全体検証

## 決めたこと

- **登録先**: `uno` は `lib/roomKinds.ts`（`roomTitles` / `roomKinds`）にだけ登録し、`lib/game.ts`（ターン制盤面ゲーム）には入れない。
- **山札（108枚）**: 4色（赤 `red`・黄 `yellow`・緑 `green`・青 `blue`）各25枚（`0`×1、`1〜9`×2、`skip`・`reverse`・`draw2`×2）＋ワイルド（`wild`）×4＋ワイルドドロー4（`wild4`）×4。各カードは不変の整数 ID `0..107` を持つ（`L-035`）。
- **遊び方と人数**:
  - CPUと対戦: 2〜4人（人間1＋CPU1〜3、強さ3段階: やさしい `easy`・ふつう `normal`・強い `hard`）。
  - 1台で遊ぶ: 2〜4人（人間2〜卓人数＋残りCPU）。手番交代時はカーテンを表示し、次の人が「手札を見る」を押すまで**手札の DOM を出力しない**。
  - 部屋をつくる: 2〜4人（人間2〜卓人数＋残りCPU）。6桁の番号・QR・招待リンクで参加。CPU が 0 人のときも内部の `options.level` には既定値 `'normal'` を保持する。
  - 部屋に参加: 6桁の部屋番号を入力。ゲスト参加可。招待専用の部屋には番号では入れない。
  - フレンドを招待: 卓人数2〜4人（人間2人＋残りCPU）。CPU が1人以上入る場合は招待時に `level` を選択可（既定 `'normal'`）。
  - チュートリアル: 3段階の対話練習（1: 色または数字を合わせる、2: ワイルドで色を選ぶ、3: 手札2枚から UNO! を宣言して出し、次手で上がる）。
  - 入口: ホームのゲーム一覧、共通の「CPUと対戦」一覧、共通の「チュートリアル」一覧、フレンド一覧から開ける。
- **配札と開始**: 各席に7枚配る。最初の場札は数字カード（`0〜9`）が出るまで山札へ戻して混ぜ直す。最初の場札の色が初期の `activeColor`。最初の番はローカルでは1番（CPU戦はあなた）、オンラインは作成者（席0）から始め、再戦のたびに `(starter + 1) % count` へ回す。
- **操作の表現（ローカル・オンライン共通）**:
  - オンラインの HTTP コマンドは既存カード卓と同じ `op: 'move'` に統一する（`resign` / `tick` / `next` / `cancel` は既存どおり）。
  - `Move` 型: `{ key: 'play', card: number, color?: Color, uno?: boolean }`（ワイルド系は `color` 必須、色札で `color` 指定時は拒否）| `{ key: 'draw' }` | `{ key: 'pass' }` | `{ key: 'catch' }`。
- **出せる札**: `activeColor` と同じ色、`topCard` と同じ値、`wild`、または**手札に `activeColor` のカードが1枚も無いとき**の `wild4`。重ね出しは無し。
- **特殊効果**:
  - `skip`: 次のアクティブな席を1人飛ばす。
  - `reverse`: アクティブな席が3人以上なら進行方向（`direction: 1 | -1`）を反転。**2人（アクティブ人数が2人のときを含む）ならスキップ扱い**で、出した人が続けてもう1回行動する。
  - `draw2`: 次のアクティブな席が山札から最大2枚引いて手番を飛ばされる。
  - `wild`: 選んだ色が新しい `activeColor`。
  - `wild4`: 選んだ色が新しい `activeColor` になり、次のアクティブな席が山札から最大4枚引いて手番を飛ばされる。
- **山札から引く・パス**:
  - 自分の番（かつ `pendingDraw === null`）に `{ key: 'draw' }` で1枚引ける。
  - 引いた札がその場で出せるなら `pendingDraw` に入り、`{ key: 'play', card: pendingDraw, color?, uno? }` か `{ key: 'pass' }`（手札に残す）だけを選べる。
  - 引いた札が出せなければそのまま手札へ加わり、次のアクティブな席へ移る。
- **山札補充と全パス終了**:
  - 山札が空になったら `topCard` を残して捨て札を混ぜ直して山札にする。
  - `{ key: 'draw' }` で補充しても空のときは何も引かずに次席へ進み、`consecutivePasses` を +1。`draw2`・`wild4`・`catch` の罰則ドローは引ける枚数だけ引く。
  - `{ key: 'play' }`、1枚以上引けた `{ key: 'draw' }`、`draw2`/`wild4` の実行時は `consecutivePasses = 0` に戻す。`{ key: 'catch' }` は変更しない。
  - `consecutivePasses >= activeCount` になったら終了（投了で山札にカードが戻った場合は `consecutivePasses = 0` にリセットして続行し、山札に戻らない場合のみ再判定する）。
- **UNO宣言と忘れ指摘**:
  - 次の手番が自分以外の席になる `{ key: 'play' }` の結果、手札がちょうど1枚になる場合（2枚→1枚、および1枚＋`pendingDraw` から `pendingDraw` を出して1枚）に `uno: true` が必要。
  - 対象外の手では UI の `UNO!` トグルを無効化してリセットし、サーバーに `uno: true` が届いても無視する。
  - 必要な手で宣言が無ければ `unoExposed = seat`。次の手番の人が出す・引く前に `{ key: 'catch' }` を送ると忘れた人に最大2枚配り、`unoExposed = null` にしてそのまま**次の人の手番を続行**する。指摘せずに出す・引くと `unoExposed = null` で見逃しになる。
- **勝敗・得点・順位**:
  - 手札を0枚にした席が1位（`winner: seat`, `draw: false`）。
  - 全パス終了時はアクティブ席を `(hand.length 昇順, handPoints 昇順, seat 昇順)` に並べ、最上位2席以上が `(hand.length, handPoints)` で同値なら引き分け（`winner: null`, `draw: true`）、単独なら最上位席が `winner`。
  - 3〜4人オンラインでアクティブな人間席が0人になったら即終了し、残るアクティブ席を上記順・投了席を逆順にした `order` を入れ、`winner: null`, `abandoned: true` として CPU 進行を停止する。
  - `score`: `winner !== null` のとき勝者の `score` は他席（非投了アクティブ席）の残り手札の合計点（数字=額面、記号=20、ワイルド系=50）。それ以外・引き分け・中断・投了席は `0`。
  - `order`: アクティブ席順＋投了席（投了順の逆順）。
  - `UnoResult` の `place`・`result`: 投了席（`quit: true`）は `place: null, result: 'loss', score: 0`（3〜4人オンラインでも投了時点で `retired[seat]` で出力）。引き分けの最上位タイ席は `place: 1, result: 'draw', score: 0`、他のアクティブ席は `place >= 2, result: 'loss', score: 0`。単独勝利時は勝者 `place: 1, result: 'win', score: 合計点`、他アクティブ席 `place >= 2, result: 'loss', score: 0`。
- **投了**:
  - オンライン対戦のみ（相手手番中でも可、`op: 'resign'`）。確認ダイアログは `Online.tsx` のローカル `overlay` state で管理し、`table`/`seat`/`round`/`ply`/`version` のいずれかが変化するか終局したら自動で閉じる（`L-037`）。
  - 2人卓は残る1人の勝ちで終了。
  - 3〜4人卓は投了席の `hands[seat]` と（`turn === seat && pendingDraw !== null` なら）`pendingDraw` を**山札の底**へ戻して `pendingDraw = null` とし（108枚保存則）、`resigned` に追加。`unoExposed === seat || turn === seat` なら `unoExposed = null`。手番席だった場合は次のアクティブ席へ手番を移す。終了判定は **アクティブ人間0人（`abandoned: true, winner: null`）→ 残アクティブ1人（`winner: active[0]`）→ 全パス（`consecutivePasses >= activeCount`）** の順で行う。
  - 投了が発生した卓は再戦不可。
  - ローカル（CPUと対戦・1台で遊ぶ・チュートリアル）には投了ボタンを置かず、進行中の退出は確認ダイアログ、決着後はローカル・オンラインとも確認なしで即退出できる（`busy` 中は抑止、`L-8562`）。

## CPU（`lib/uno/cpu.ts`）

- 入力は `UnoView` のみ。他席の手札・山札・他席の `pendingDraw` は引数に存在しない（`L-8500`）。
- `easy`: 合法手ほぼランダム、UNO宣言率65%、指摘率40%。
- `normal`: 色一致・記号・最多色選択を適度に活用、UNO宣言率90%、指摘率75%。
- `hard`: `unoExposed` が他席なら必ず `catch`。妨害札・高得点札・少ない手札の相手を優先し、色選択は手札の枚数と合計点で決定。`wild`/`wild4` は可能な範囲で温存。UNO宣言率100%。
- `random` 注入で決定的にテストする。

## 画面・操作・アクセシビリティ

- ホームの `.covers` に `UnoCard`（1〜4人・3〜10分）を追加。
- 4色は色覚多様性に配慮してシンボル（赤●・黄▲・緑◆・青■）と日本語 `aria-label` を併記。
- 手札トレイは「1回タップで選択→2回目タップか『出す』で確定」、ワイルド系は4色ボタンで確定。`UNO!` トグルは手番中で他席へ渡る結果1枚になる合法手があるときのみ活性。
- リストの `key` は不変 ID（カード ID、席番号、ログ連番）のみ（`L-416`）。手札や操作部品の `useMemo` に毎描画新規生成のオブジェクトを渡さない（`L-665`）。
- 効果音は共通設定に従い、`ply` の増加につき1回だけ鳴らす（再描画で鳴らし直さない）。`prefers-reduced-motion` を尊重する。
- 状態欄（`role="status"`）や公開ログには、他席が引いた非公開札の ID・色（`pendingDraw` からパスされた札を含む）を一切出さない（`L-8500`）。
- 320×568 / 390×844 / 844×390 / 1366×820 の全サイズで盤面・手札・操作ボタンが画面内に収まり、キーボードで全操作でき、状態更新後もフォーカスを維持する。

## オンライン・成績・復帰・配布

- **部屋**: `lib/cardRoom.ts` を使い、目印は `un: 1`。
  - `lib/roomHttp.ts`: `Command` に `un?: number`。
  - `app/roomClient.ts`: `LiveUno` 型、送信ボディに `un: 1`、`State` ユニオンに `UnoSnapshot`。
  - `lib/rooms.ts`: `create`/`invite` の許可ゲームと `cmd.un !== 1` チェック、`answerInvitation` の `cmd.un !== 1` チェックと `joinUno`、`snapshot`/`handle` すべてで `'un' in state` を `'participants' in state`（麻雀判定）より前に置く。
  - 判定順: 世代（`cmd.un === 1`）→ 卓 ID → 参加者認可 → 版 → 手番（`op === 'move'` のみ）→ 入力検証。
  - `UnoSnapshot.record`: `UnoResult | undefined`（`lib/tableVote.ts` の `canRenewVote` が求める `{id: string; quit?: boolean}` を満たす）。
- **結果不明時の制御（`L-1344`）**:
  - `move`/`resign`/`next` の通信失敗（`network` / `unavailable` 等）時は、先行する定期照会を `invalidate()` で無効化し、操作をロックして `unconfirmedUno` 相当の状態で最新盤面を1回だけ再読込し、`table`/`round`/`ply` と照合して確定状態を反映する（二重送信しない）。
  - `op: 'next'` の `conflict` は `app/useTable.ts` の `agreeNext` に `'un' in now` / `'un' in latest` を追加し、`canRenewVote` で「同一結果かつ他席の投票だけが増えた場合」に限り再送する。
- **成績（`lib/uno/result.ts`, `lib/uno/records.ts`）**:
  - 接頭辞 `banbiyori-uno-v1-`。ログイン中の CPU戦・オンラインのみ保存。ゲスト・1台・チュートリアルは保存しない。
  - 9キー固定 `{ id, at, mode, count, level, place, score, result, quit }`。`mode`: `'cpu'|'online'`, `count`: `2|3|4`, `level`: `'easy'|'normal'|'hard'`, `score`: `0..4000` 整数。
  - `quit === true` → `mode === 'online' && place === null && result === 'loss' && score === 0`。`quit === false` → `win` は `place === 1`、`draw` は `place === 1 && score === 0`、`loss` は `place >= 2 && place <= count && score === 0`。
  - `validUnoEntry`: `e.revision === 0`、`typeof e.value === 'string' && e.value.length <= 512`、`e.key === unoPrefix + row.id`。`resultBook` から `unoSaveStatus`・`saveUno`・`readUno` を公開。
  - `app/Results.tsx` の `Breakdown`: CPU戦は強さ別、オンラインは人数別（2〜4人）。
- **既存接続（すべて必須）**:
  - `lib/player/records.ts`: `unoPrefix` 検証分岐、`banbiyori-seat-v1` の許可リストに `'uno'`。
  - `lib/player/guestCleanup.ts`: 正規表現に `uno`。
  - `lib/roomResume.ts`: `unoVotePending` / `keepUnoSeat`、`rememberRoom` で `room.record` 到着時（終局および3〜4人オンラインの途中投了席 `retired[seat]` の両方）に `saveUno` し、未同期（`book.changed(key)`）なら同期完了まで `seatKey` を保持して `watchPlayer` で解放（再戦投票中は保持、途中投了席は同期完了後・ゲストは即 `clearRoom`）。
  - `app/useTable.ts`: `uno` state、`createUno`、`submitUno`、`invite()` 型、`agreeNext`・`submitTable` の `'un'`、`accept` のゲスト終了後 `view`/`record` 除去ガード・`table` 一致時の旧版破棄、`connect` のゲスト再戦待機判定と URL 抑止、`resumeRoom` の URL 抑止、`poll` の `'un' in snapshot` 分岐（`view?.options.length` を踏まない）、`unconfirmedUno` と `noRematch` 対応、`home()`、`online`/`active` 合成。
  - `app/BoardApp.tsx`: `UnoCard` / `Uno` / `UnoOnline` / `Tutorial` / `arenaLayer` / `confirmFriends`、および `SeatNotice` 表示条件に `t.uno` を追加（成績は `SaveStatus`、復帰先は `SeatNotice` で分離）。
  - `app/Pieces.tsx`, `app/Solo.tsx`, `app/Tutorial.tsx`, `app/FriendControls.tsx`, `app/Friends.tsx`, `app/friendPanel.ts`, `app/Results.tsx`, `app/globals.css`。
  - `app/results.css`: `.result-game.all` の `grid-row: span 2` 解除＋`grid-template-columns: repeat(8, minmax(0, 1fr))`（8×2 = 16枠、`.all-icon` 高さも通常行に合わせる）。`@media(max-width:574px)` は8列2行、`@media(max-width:365px)` は `repeat(4, minmax(0, 1fr))`（4×4 = 16枠）。
- **配布**: `scripts/service-worker.js`（`uno: 'UNO'`）、`app/Guide.tsx`（全16ゲーム）、`app/Player.tsx`（15種類の対戦ゲーム）、`README.md`、`android/AndroidManifest.xml`（`versionCode="40"`, `versionName="1.35.0"`）、`public/offline.html`、`public/sw.js`、`outputs/board-game-1-35-0.html`、`outputs/board-game-1-35-0.apk`。

## 確認

- 新規単体テスト: `test/uno-cards.mjs`, `test/uno-game.mjs`, `test/uno-cpu.mjs`, `test/uno-records.mjs`, `test/uno-rooms.mjs`。
  - `L-8500` 必須検証: 他席手札・山札順・他席 `pendingDraw` を差し替え、同一 RNG で CPU 判断が不変かつ応答・公開ログに非公開情報が一切含まれないこと。
  - `L-187` 必須検証: 優先順位・防御分岐が同時に成立する入力（`wild4` 色制限と通常一致、`reverse` 2人対3人以上、`pendingDraw` 中の他札禁止と `uno` 宣言、`catch` と `consecutivePasses`、3〜4人投了時の `winner`/`abandoned`/`consecutivePasses` 同時成立）をテストし、各分岐を1か所壊した変異で狙ったテストが落ちること。
  - `L-8555` 必須検証: 保存失敗中の再戦・部屋失効・3〜4人途中投了で結果と再試行が残ること。
- 更新する既存テスト:
  - 件数・一覧の期待値更新（15→16 / 対戦14→15）: `test/lobby-games.mjs`, `test/hockey-results.mjs`, `test/memory-online-browser.mjs`, `test/speed-online-browser.mjs`, `test/speed-release-browser.mjs`, `test/tag-browser.mjs`, `test/push-worker.mjs`。
  - `un: 1` フラグと `uno` 招待オプション追加: `test/push.mjs`（`roomKinds` を動的走査するため件数は自動追従）。
- 変更なしで回帰実行: `test/guest-records.mjs` ほか全既存単体テスト。
- 画面テスト（Chrome / WebKit）: `test/uno-browser.mjs`（状態更新後のフォーカス維持 `L-416`、ダイアログ/非表示での CPU 残り時間保持停止・再開 `L-580`、決着後即退出 `L-8562`、1台カーテン DOM 非露出、4画面幅、成績保存/非保存）、`test/uno-online-browser.mjs`（応答消失後の二重適用防止と再読込照合 `L-1344`、古い応答後着 `L-040`、投了確認自動閉鎖 `L-037`、フレンド招待・再戦・投了・非公開情報）、`test/uno-release.mjs`、`test/uno-release-browser.mjs`。
- 全体確認: `npx tsc --noEmit`、`npm run lint`（エラー0）、`npm run build`。
