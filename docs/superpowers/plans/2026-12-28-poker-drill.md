# ポーカーの次の一手 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 本人のポーカー履歴で見つかった悪手候補を、答えを伏せたまま解き直せるようにする。[#29](https://scrum-board-ajs5phscdq-an.a.run.app/items/29?project=25)

**Architecture:** 検証済みの再生記録から本人の選択だけを分析し、出題に使う手と採点を切り分ける。進捗だけを本人の記録に追加する。履歴と練習一覧が同じ問題画面を開く。

**Tech Stack:** React、TypeScript、既存のプレイヤー同期、Node.js、Playwright、WebView

**Spec:** `docs/superpowers/specs/2026-12-28-poker-drill-design.md`

## Global Constraints

- 1.24以降のログイン中のCPU・通信対戦、2方式、2〜6人。ゲストと例題は練習も非保存。実戦の操作、対戦結果、チップを書き換えない。本人の情報に限定する（L-001、L-571、L-463、L-8500）。
- 操作直前の情報で端末内512試行、交換32通り。比較前に丸めない。交換後は本人の当初の札も渡す。ヒントOFF、閉じる操作、狭い画面に対応。設計書の決定事項と各タスクの知見を適用する。
- 検証を先に書き、未実装で失敗したことを確認後に実装する。関連テストを通し、責務ごとに対応するテストと組にする。コミットは開発フローのレビュー後に各まとまりの単位で行う。

## Review Focus

- 6人卓でCPUや相手の操作を挟んでも、本人の直前の状態から出す。結果や交換後の札が見えない。
- 入力した増額が既定の半ポットより好成績なら認める。交換の選択順、同率、僅差、ちょうど閾値、実戦と同じ手を区別する。
- 初回、ヒント、答えを見て訂正、再挑戦の進捗が二重にならず、ゲストや別の人の記録に移らない。
- 読み込み途中の出題と追加、モード変更、中断、同じ識別子で不整合の記録があっても別の問題を混ぜない。
- 320px幅でも選択と解説が収まり、分析からの移動、端末の戻る操作、連打やヒント無効化でも実戦には影響しない。

---

### Task 1: 出題と採点

**Files:** 作成 `lib/poker/drill.ts`, `test/poker-drill.mjs`。変更 `lib/poker/review.ts`。

**Interfaces:** `Replay`, `PokerResult`, `Finding`, `review(v:View,actual:Move,initial?:number[]):Generator<void,Advice>` を使う。`Exercise={record:PokerResult;seat:number;finding:Finding}`、`Problem={v:View;initial:number[];finding:Finding}`。`exercises(record:PokerResult,game:Replay,findings:Finding[]):Exercise[]`、`restore(item:Exercise,game:Replay|null):Problem|null`、`grade(problem:Problem,answer:Move):Generator<void,Grade>`。`Grade={advice:Advice;verdict:'best'|'also'|'repeat'|'retry'}`。

- [x] **1.1** 既存の記録例で `assert.equal(exercises(r,game,findings)[0].finding.step,24)`、`assert.equal(p.v.result,undefined)`。先払いだけ、相手、僅差、不一致を除く。交換直前と交換後の入力を比較し、交換の選択順を変えても採点が同じことを検査する。未実装で次のコマンドが失敗することを確認。
- [x] **1.2** 分析と同じ順に本人の悪手候補だけを取り出す。開く際に `frames[step-1]` の手番、席、ルール、実戦の操作を再確認する。比較は既存の操作同値判定を共有し、試行中の採点に実戦結果を渡さない（L-191、L-8472、L-8499、L-8503、L-8505）。
- [x] **1.3** 合法な回答額を含めて既存の分析をやり直す。実戦と同じなら repeat、最高と同率以上なら best、実戦より平均が高く、今回の最高との平均差が `max(2,ポット×0.05,差の標準誤差×3)` 以下なら also、それ以外は retry。任意額、全額、違法な額、重複札、同率、境界両側を検査する。
- [x] **1.4** `node --experimental-strip-types --test test/poker-drill.mjs test/poker-review.mjs test/poker-replay.mjs` で全件成功。

### Task 2: 個人の練習記録

**Files:** 作成 `lib/poker/practice.ts`, `test/poker-practice.mjs`。変更 `lib/player/records.ts`。

**Interfaces:** 1の `Exercise`、既存の `activeBook`, `parseTrack`, `startTry`, `repair` を使う。`progress(item:Exercise):'solved'|'review'|undefined`、`remember(item:Exercise,answer:Attempt,first?:number):number|undefined` は初回時刻または保存失敗を返す。`validPracticeEntry(entry:Entry):boolean` で同期の入力を検証する。

- [x] **2.1** `assert.equal(progress(item),undefined)` から miss → 同じ初回時刻の訂正 → 次回の miss でも solved のまま、同じ手数の別人・別卓は未挑戦というテストを追加。下のコマンドで失敗を確認する。
- [x] **2.2** `banbiyori-poker-v1-drill-` とハンドID、0〜5の席、1〜1024の手数で識別する。追加内容は練習の集計と試行日時だけ。初回の自力、ヒント、誤答、解答閲覧を区別し、訂正で初回を増やさない。本人の保存領域以外には書かない。無効なキー、壊れた値、競合を検証する（L-470、L-8504、L-137）。
- [x] **2.3** `node --experimental-strip-types --test test/poker-practice.mjs test/guest-records.mjs test/players.mjs test/poker-sync.mjs` でゲスト、別アカウント、記録の再読込、既存同期を含めて成功。

### Task 3: 履歴の走査と例題

**Files:** 作成 `lib/poker/pack.ts`, `lib/poker/examples.ts`, `test/poker-pack.mjs`。

**Interfaces:** 1の `exercises` と `restore`、`analyze(game:Replay)`、`readReplay(r:PokerResult)` を使う。`scan(rows:PokerResult[],emit:(batch:Batch)=>void):Generator<void,void>`。Batch は調べた数、手順なし、読込・分析の失敗数、Exercise配列を含む。`example(variant:Variant):Generator<void,Problem>` から未保存の問題を作る。

- [x] **3.1** 手順なし、不一致、先払いだけ、両方式の正常な対戦を混ぜ、`assert.equal(batch.checked,rows.length)` と中断後の通知なしを確認する。例題は両方とも本人が選べ、最善候補が実戦例を上回ることを試験する。下のコマンドで失敗を確認する。
- [x] **3.2** 分析の区切りごとに処理を返し、ハンドの完了時だけ件数と問題の一覧を公開する。確定した一覧を後から変更しない。例題は固定した合法な手順で、賭けと交換の1問ずつを用意する。保存領域に触れず、通常と同じ採点を使う（L-8480、L-037、L-108、L-7773）。
- [x] **3.3** `node --experimental-strip-types --test test/poker-pack.mjs test/poker-drill.mjs` で全件成功。

### Task 4: 一問の操作と対戦履歴からの練習

**Files:** 作成 `app/poker/Drill.tsx`, `app/poker/Question.tsx`, `app/poker/Feedback.tsx`, `app/poker/Comparison.tsx`, `app/poker/schedule.ts`, `app/poker/drill.css`, `test/poker-drill-browser.mjs`。変更 `app/poker/Actions.tsx`, `app/poker/History.tsx`, `app/poker/Review.tsx`, `app/poker/Replay.tsx`, `app/globals.css`。

**Interfaces:** 1〜3の Exercise、Problem、grade、remember、scan、example を使用。`PokerRound({items,close}:{items:(Exercise|{example:Variant})[];close:()=>void})` が一周分のダイアログを描画。`schedule<T>(work:Generator<void,T>,done:(value:T)=>void,fail:()=>void):()=>void` がキャンセル関数を返す。既存の Felt、手札の絵、金額の上下限と入力、分析の手の表示を活用。

- [x] **4.1** 履歴の例で `assert.equal(await button(past,'次の一手').count(),6)`、最初の手で `assert.equal(await quiz.locator('.pk-option').count(),0)`。交換前の札、全額コール、任意額と無効入力、誤答・やり直し、解答表示、該当する分析からの起動、戻る、先払いだけの終了を確認するテストを先に書く。変更前のローカル版で新ボタンがなく失敗することを確認。
- [x] **4.2** 一問ずつ直前の卓を描画し、入力と「答える」を分ける。金額と交換札は確定まで変更できる。札を0枚交換できる。公開された直近の操作と残高を示す。ヒントには、手役や追加負担など今見えている情報に基づく着眼点だけを表示する。実戦用の推奨操作は出さない。両方式でヒントON時にも答え、実戦の手、交換結果を表示しないことを確認し、ヒントOFFと表示中の設定変更を反映。採点待ちに再送させず、中断した計算の続きは保存させない（L-108、L-408、L-475、L-687）。
- [x] **4.3** 解答後は手取りの平均と理由、回答と実戦と提案を比較。試算条件を読めるようにし、僅差の丸めを考慮する。初回の結果と解き直しを別に扱う。保存競合を再現し、保存失敗を明示して次へ進めることを確認する。誤答・解答閲覧後に訂正しても初回成績を保つこと、まとめから要復習だけを再挑戦するときに限り新しい出題として回数が増えることを試す。次へ進むとヒント・回答・スクロールを初期化し、最後に初回の結果と要復習の出題を提示する（L-580、L-684、L-8506）。
- [x] **4.4** 対戦履歴の各行とCPU分析の悪手候補から開き、対象がない場合や閉じた場合は元画面に戻れるようにする。操作先は練習用の関数だけに限定する。ローカル版を再ビルドして `node --experimental-strip-types test/poker-drill-browser.mjs http://127.0.0.1:8820/ history` と `node --experimental-strip-types test/poker-history.mjs` が成功。

### Task 5: 練習一覧と両方式への入口

**Files:** 作成 `app/poker/Pack.tsx`。変更 `app/Drills.tsx`, `app/StudyGames.tsx`, `app/poker/Setup.tsx`, `app/poker/usePoker.ts`, `app/poker/drill.css`, `test/poker-drill-browser.mjs`。

**Interfaces:** 2のprogress、3のscanとBatch、4のscheduleとPokerRoundを使用。`PokerPack()` は現在の本人の記録から遊び方別の一覧と例題を表示。ほかのゲームの弱点分析・日課には入口を追加しない。

- [x] **5.1** ホームとポーカーのメニューから開き `assert.equal(await button(shelf,'ポーカー').count(),1)`。両方式の例題で、ゲストとログイン済みの保存内容が変わらないことを検証。未実装で新規テストが失敗することを確認。
- [x] **5.2** 履歴を種類別に新しい順で8件ずつ確認し、未確認数と追加の操作を示す。途中で始めた一周は固定。種別切替と終了時に中断する。未挑戦・正解済み・要復習、成績だけ、読込失敗や対象なしを分ける。個別出題と同じ進捗を読む。設計の一覧とその回の集計を混同しない（L-7681、L-8480）。
- [x] **5.3** 320px、390px、PC、WebKitで `node --experimental-strip-types test/poker-drill-browser.mjs http://127.0.0.1:8820/`（narrow, wide, webkit も実施）を通す。追加読込、設定OFF、タブ移動、アカウント再読込、既存の練習入口と実戦操作の独立を確認する。

### Task 6: 使い方と配布内容の検証

**Files:** 変更 `app/Guide.tsx`, `README.md`, `android/AndroidManifest.xml`, `public/offline.html`, `public/sw.js`。試験 `test/poker-drill-browser.mjs`。

**Interfaces:** 4・5の入口・練習・採点と既存の `scripts/shell.mjs`、`scripts/standalone.mjs`、Sitesのビルド手順を使用。

- [x] **6.1** ヘルプに練習の対象、試算と別解、ゲストの非保存が書かれているかを `assert.match(text,/ポーカー.*悪手候補/)` で検査し、まず失敗させる。記録の条件・再挑戦・例題を案内する。
- [x] **6.2** 配布を1.25.0（Android 29）に上げる。シェルを再生成してWebとPC単体版をビルドする。全自動テスト、`node node_modules/typescript/bin/tsc --noEmit`、`npm run lint`、両方式の解答と元の再生・分析・既存の練習入口を確認し、エラーがないことを確認する。
## 配布後の確認

マージ後に同じmainのWeb版とAndroid更新版を照合する。練習例の操作、別々の利用者での保存範囲、既存対戦への影響を確認し、配布に固有の結果はチケット完了前に記録する。
