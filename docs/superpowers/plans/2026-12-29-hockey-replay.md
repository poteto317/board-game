# エアホッケーのリプレイと動きの分析 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 対戦履歴の試合を任意時点から再生し、自分が取った動きと改善例を画面で比べられるようにする。

**Architecture:** 固定刻みの物理計算で確定した位置だけを記録する。成績に紐付けた別キーの記録を必要時に読み、本人視点の時系列から台と見直し場面を作る。試合の時計とリプレイの時計は独立させる。

**Tech Stack:** TypeScript、React、Canvas 2D、D1、Node.js 22、Playwright、Android WebView。

**Spec:** [設計](../specs/2026-12-29-hockey-replay-design.md)・[かんばん #34](https://scrum-board-ajs5phscdq-an.a.run.app/items/34?project=25)

## Global Constraints

- ログインした本人のCPU全難易度・オンライン全経路の完走だけを個人成績に残す。ゲスト、1台2人、練習、未決着は対象外。旧得点と既存のポーカー等の保存互換を保つ。
- 画面録画、音声、氏名、連絡先、入力や認証情報を保存しない。台は本人が下側の青。保存量は詳細1件200,000バイト以内、毎秒30コマ、1/30秒単位でのシーク、±5秒、速度0.25・0.5・1・2倍。先に5点。追加サービスなし。
- 開発手順に従い、実装と対応するテストはレビュー後に依存順でまとめてコミットする。途中は未コミットで検査し、作業ブランチをメインから分離する。配布対象はマージした版。各タスクではテストを実装前に失敗させ、実装後に同じ検査を通す。
- 参照した知見は L-001、L-037、L-901、L-1067、L-1796、L-8330、L-8504、L-8528、L-1018、L-1041、L-1060、L-8480、L-8530、L-1344、L-8478。特に読取の本人確認、記録と結果の一致、再送、世代、座席変換、配置リセット、時計、モーダルの終了を確認する。

## Review Focus

- 決着を知らせる応答だけが失われたら、読取りで同じ試合を復元し再戦には持ち越さない。
- 同じ対戦を両側から開いても、失点・左右・本人の得点が入れ替わらない。
- 長い試合で記録点が減っても、得点境界と仕切り直しをまたいだ偽の軌道を作らない。
- 結果と詳細の保存順が逆でも、別人や別の試合の内容が混ざらない。
- 連続シーク中の反転、最終コマからの巻き戻し、非表示・再表示後に古い時計で進まない。

---

### Task 1: 確定した位置と時刻の記録

**Files:**
- Create: `lib/hockey/tape.ts`, `lib/hockey/timeline.ts`
- Test: `test/hockey-tape.mjs`

**Interfaces:**
- Consumes: 既存の Match の field、phase、scorer と Side、Point。
- Produces: tape.ts の `newTape(): Tape`、`capture(tape:Tape,frame:number,match:Pick<Match,'field'|'phase'|'scorer'>):void`、`unpack(data:string,side:Side):Pose[]|null`。timeline.ts の `timeline(data:string,side:Side): Film|null` と `sampleAt(film:Film,tick:number): Pose`。Tape は data と stride を持つ。Pose は tick、field、phase、score、scorer。Film は frames、goals（得点のフレーム添字）、duration（tick）、coarse。

- [x] **Step 1: 失敗する記録とシークの例を書く**

```js
// 同一試合の両席を確認し、先頭・最終・各得点の両側を選ぶ
assert.deepEqual(sampleAt(blue,blue.duration).score,[5,3])
assert.deepEqual(sampleAt(red,red.duration).score,[3,5])
assert.deepEqual(sampleAt(blue,firstGoal-1).score,[0,0])
assert.equal(sampleAt(blue,reset).field.puck.y,450)
assert.equal(long.coarse,true)
assert.equal(timeline(damaged,0),null)
```

- [x] **Step 2: 未実装を確認する**　`node --experimental-strip-types --test test/hockey-tape.mjs` で記録関数が見つからず失敗する。
- [x] **Step 3: 記録と参照を実装する**　最初の配置を0にし、時刻と状態を5文字、両マレットとパックの6座標を10文字に固定する。各文字は64種類。得点はゴールを通過した側から導出し、順序、配置、得点後のリセット、最終5点を検証。静止中は最初の配置を保持する。12,000点で間隔を広げ、最初と最後、状態切替、ゴール直前を優先して保護する。保護点だけでも超えるときは記録不能にする。時刻を二分探索し、プレーが連続する区間のみ表示用に補間する。
- [x] **Step 4: 検証する**　同じコマンドで成功し、6分以上の試合、先後の視点・左右、無得点での再サーブ、負数と末尾超過、破損や大きすぎる記録も試す。

### Task 2: 成績とリプレイの安全な保存・読取

**Files:**
- Create: `lib/hockey/archive.ts`
- Modify: `lib/hockey/records.ts`, `lib/player/records.ts`, `lib/player/api.ts`, `lib/player/client.ts`
- Test: `test/hockey-records.mjs`, `test/players.mjs`

**Interfaces:**
- Consumes: Task 1 の timeline、既存の HockeyResult、Book、Entry。
- Produces: archive.ts の `filmPrefix`、`parseFilm(raw:string|null,result?:HockeyResult):Film|null`、`validFilmEntry(e:Entry):boolean`、`filmRequirement(e:Entry)`。records.ts の `saveHockey(result:HockeyResult,data?:string,side?:Side):boolean` は既存の成績保存の成否を返す。非同期保存後の表示は `hockeySaved(id:string):{score:boolean;film:boolean}` で、本人のBookから2件の存在と各キーの競合を別々に取得し、同期状態と組み合わせる。client.ts の `fetchHockeyFilm(tag:string,id:string):Promise<string|null>`。

- [x] **Step 1: 認可と整合性のテストを先行する**

```js
assert.deepEqual((await save(a,film,score)).saved,[true,true])
assert.equal((await load(a)).entries.find(e=>e.key===film.key).value,'@')
assert.equal((await send(b,{op:'hockeyFilm',id})).value,null)
assert.equal((await send(a,{op:'hockeyFilm',id})).value,film.value)
assert.equal(parseFilm(film.value,{...result,at:result.at+1}),null)
```

- [x] **Step 2: 失敗を確認する**　`node --experimental-strip-types --test test/hockey-records.mjs test/players.mjs` で新しい詳細が保存されない。
- [x] **Step 3: 保存・取得を実装する**　循環参照を避けるためスコアの純粋な検証が必要なら `lib/hockey/result.ts` に分離する。詳細は独立した接頭辞に v、result、side、data だけのJSONを保存する。結果のキー・日時・強さ・点数と照合して、既存の prerequisite と同じ所有者のDB書込条件につなぐ。会員用一覧ではSQLのCASEで詳細の値を @ に置き換える。単件読取は照合済みの本人だけに限定。会員切替、再送、旧得点、詳細が競合したときの成績維持を検査する。
- [x] **Step 4: 検証する**　上記に test/member-book.mjs と test/poker-records.mjs を加え、最大長・順序逆転・別人・旧版・ゲストで成功する。

### Task 3: 対戦の進行と記録の接続

**Files:**
- Modify: `app/hockey/useRink.ts`, `app/hockey/History.tsx`, `lib/hockey/session.ts`, `lib/hockey/room.ts`, `lib/hockey/seat.ts`, `lib/roomHttp.ts`, `app/hockey/channel.ts`
- Test: `test/hockey-rooms.mjs`, `test/hockey-seat.mjs`, `test/hockey-results.mjs`, `test/players.mjs`

**Interfaces:**
- Consumes: Task 1 の capture、Task 2 の saveHockey、既存の fps、ticks と activeBook。
- Produces: CPU の `finish(match:Match,data?:string):void`、オンライン部屋の任意フィールド tape、`hockeySnapshot(row:Row,r:HockeyRoom,id:string,now:number,known?:string)` に決着時だけ付ける `film?:string`、Command に受領済みのID `known?:string`。

- [x] **Step 1: 試合と保存を横断するテストを書く**

```js
assert.equal(live.film,undefined)
assert.equal(guest.film,undefined)
assert.ok(timeline(final.film,final.seat))
assert.equal(retry.film,final.film)
assert.equal(received.film,undefined)
assert.equal(rematch.frame,0)
assert.equal(rematch.film,undefined)
```

- [x] **Step 2: 未接続を確認する**　`node --experimental-strip-types --test test/hockey-rooms.mjs test/hockey-seat.mjs test/players.mjs` と、テスト用Webでの `node test/hockey-results.mjs` で会員の完走に記録がない。
- [x] **Step 3: 同じ試合に一度だけ結び付ける**　CPUは会員本人の固定ステップ8回につき1回と最終で採取し、Reactの再描画や停止をまたいでカウンタを維持する。オンラインはどちらかが会員の初回の両者準備後に0を採取し、サーバーの advance が進んだときだけ採取。中断は維持、途中退出・再戦は破棄、旧版途中は新たに開始しない。キュー再送や書込競合は確定チェックポイントから再計算する。応答は席の所有と会員であることを確認し、決着のIDと known が異なるときだけ位置を返す。本人切替を防いで座席を保存へ渡す。保存結果の文言を hockeySaved で成績と詳細に分ける。
- [x] **Step 4: 検証する**　上記に test/hockey-network.mjs、test/hockey-match.mjs を加え、CPU各強さ、両席、会員とゲスト、双方ゲスト、再接続、再送、再戦、旧試合を確認。詳細だけが容量超過・保存競合で失敗したときも成績は残り、詳細のみ失敗の通知が出ることを検査。ゲスト・練習・1台2人・途中終了に履歴がないことを確認する。

### Task 4: 記録から見直し位置と改善例を作る

**Files:**
- Create: `lib/hockey/analysis.ts`
- Test: `test/hockey-analysis.mjs`

**Interfaces:**
- Consumes: Film、Pose、ゴール幅、プレイヤーの最大移動速度、パックとマレットの半径。
- Produces: `analyze(film:Film):Scene[]`。各 Scene は判断位置 start、得点位置 end、得点した側 scorer、判断時点からの記録点 poses、見出し title、事実 actual、改善例 advice と任意の target（Point）、deadline（対象のパック位置の時刻）。時刻は tick。

- [x] **Step 1: 観測と提案を照合するテストを書く**

```js
assert.match(scene.actual,/左/)
assert.match(scene.advice,/右/)
assert.ok(scene.deadline<scene.end)
assert.ok(Math.hypot(scene.target.x-pad.x,scene.target.y-pad.y)<playerSpeed*(scene.deadline-scene.start)/fps)
assert.equal(uncertain.target,undefined)
```

- [x] **Step 2: 失敗を確認する**　`node --experimental-strip-types --test test/hockey-analysis.mjs` で分析関数が見つからない。
- [x] **Step 3: 連続する記録点から判断する**　得点ごとに直前のラリー内に絞る。失点直前に自陣へ進むパックの記録点を選び、半径の和だけ手前の守備候補が自陣内、かつ記録点に間に合う判断位置を探す。開始・終了時の横のずれ、前に出すぎた位置、守りを離れた動きを左右とタイミングで説明する。移動不要な場合は位置維持を提案。反射後の進路を優先し、記録が飛んだときや不足時は断定・矢印を避け観測と練習の目安を出す。得点時は実際のコースと、前進後に自陣中央の守備位置に戻ったなど裏付けのある良い動きを取り上げる。判別できないときは次の守りを説明する。
- [x] **Step 4: 検証する**　同じテストで左右反転、守備候補と到達時間、短いラリー、壁反射、間引き、リセットを確認。完封時の戻りを評価し、相手の自滅を本人のシュートと断定しないテストも通す。

### Task 5: 履歴から任意の時点と分析を表示する

**Files:**
- Create: `app/hockey/Replay.tsx`, `app/hockey/usePlayback.ts`, `app/hockey/paths.ts`, `app/hockey/replay.css`
- Modify: `app/hockey/History.tsx`, `app/hockey/draw.ts`, `app/hockey/hockey.css`
- Test: `test/hockey-replay-browser.mjs`, `test/friend-flow.mjs`, `test/hockey-results.mjs`

**Interfaces:**
- Consumes: Task 1 の sampleAt、Task 2 の parseFilm と fetchHockeyFilm、Task 4 の analyze と Scene、既存の Modal と台の描画処理。
- Produces: `Replay({film,analysis}:{film:Film;analysis:boolean})`、`usePlayback(duration:number,start:number)` の tick、playing、rate、seek、toggle、setRate、playScene、`drawPaths(ctx:CanvasRenderingContext2D,scene:Scene):void`。

- [x] **Step 1: ブラウザで操作を再現するテストを書く**

```js
const bar=dialog.getByRole('slider',{name:'再生位置'})
await bar.press('End')
await bar.press('ArrowLeft')
assert.equal(Number(await bar.inputValue()),Number(await bar.getAttribute('max'))-1)
await bar.press('Home')
assert.equal(await bar.inputValue(),'0')
```

- [x] **Step 2: 失敗を確認する**　ローカルのテスト用Webで `node test/hockey-replay-browser.mjs` を実行し、履歴からリプレイが開けないことを確認。
- [x] **Step 3: 単件読取と再生を実装する**　履歴モーダルを保ったまま開始位置か最初の失点（失点がなければ得点）で停止。旧記録、再試行、破損、閉じる・本人切替・期限切れ後の遅延応答を区別。台の上の本人得点と時刻、得点印、range（0〜duration、step=1、読み上げ値）、±5秒、速度4種類、再生と停止、最終後の再生を用意する。押した時点と操作中に時計を止め、選択した位置から再開。非表示・回転で停止し、閉じたら解除。残像をリセットする。各得点を時刻と点数で選べる一覧と同じ場面だけの再生を用意。判断位置に実際の動きとパックの進路、提案する方向と位置を実線・破線や記号、文章で表示。離れた時点では消し、粗い試合には補間表示を付ける。
- [x] **Step 4: 検証する**　新テストと test/hockey-results.mjs、test/friend-flow.mjs hockey を実行。再読込、会員両席と旧記録、別人とゲスト、再戦、全履歴と絞り込みからの表示、再生中の連続ドラッグ・逆転、タッチ、キー、速度、得点の変化、回転と再表示、終了からの巻き戻し、閉じた後の一覧を検証。幅320・390、横画面、PC、WebKitで画面を確認。

### Task 6: 案内と配布物をそろえる

**Files:**
- Modify: `README.md`, `android/AndroidManifest.xml`
- Generate: `public/offline.html`, `public/sw.js`
- Test: `test/hockey-replay-browser.mjs`, `test/hockey-online-browser.mjs`

**Interfaces:**
- Consumes: 完成した対戦履歴、既存のWebとAndroidのビルド手順。
- Produces: バージョン1.29.0、Androidコード33の同梱版、Sitesのビルド。

- [x] **Step 1: 更新前の版を検査する**　`node -e "require('node:assert').match(require('node:fs').readFileSync('android/AndroidManifest.xml','utf8'),/1[.]29[.]0/)"` が旧版で失敗する。
- [x] **Step 2: 配布物を更新する**　READMEに対象・操作方法・保存の範囲・旧記録と補間の制約を記載し、バージョンを合わせる。`node scripts/shell.mjs` で同梱ファイルを再生成する。
- [x] **Step 3: 最終検証する**　上記の版検査、型検査、lint、Node単体一式、Sitesビルド、ブラウザ回帰、Android署名ビルドを通す。既存の端末データを保ち、更新可能な版であることを確認する。配布結果はかんばん #34 の最後の完了条件で追跡する。

## マージ後の確認

マージ後は公開先のバージョン・配信内容と同梱版を確認し、接続中の対象実機だけを更新検査する。
