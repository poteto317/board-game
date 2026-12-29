# エアホッケーのオンライン対戦 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** エアホッケーで番号参加とフレンド招待から2人が同時に打ち合えるようにする。

**Architecture:** 部屋APIが両者の入力を集め、固定刻みで共通の試合を進める。端末は未確定の移動を先に描画し、得点と勝敗は確定値だけを使う。招待・認証・共有・保存に既存の仕組みを使う。

**Tech Stack:** TypeScript、React、Canvas、Worker、D1、Android WebView、node:test、Playwright。

**Spec:** [設計書](../specs/2026-12-29-hockey-online-design.md) ・ [#33](https://scrum-board-ajs5phscdq-an.a.run.app/items/33?project=25)

## Global Constraints

- インストール・ログイン不要の6桁の番号・共有リンク・QR。招待はフレンド本人だけが参加できる。
- 5点先取、青が自分（下側、横画面なら左側）。CPU戦・1台で遊ぶ・チュートリアルを維持する。
- 1/30秒に1入力、物理計算は1/240秒。対戦中は毎秒最大約8回。通信は既存の /api/room と rooms のみ。
- ゲスト・中途終了は成績を残さない。確定した勝敗はログイン中の本人だけに保存する。
- 同じ通信仕様をサーバーと端末で順に実装するため、専用ブランチで executing-plans を使用。各節の検証結果を記録し、feature の規定に従ってコミットはレビュー後に責務順で作成する。

## Review Focus

- 赤側でも横画面で手前に指を置くと自分だけが動く（1・4）。
- 更新に成功した直後に応答を失っても打撃や得点を二度適用しない（2・3）。
- 再利用された番号や別の会員に前の操作・結果が紛れない（2・4）。
- 通信断、回転、別画面からの復帰では、操作を持ち越さず2人の同意を待つ（2・4）。
- 決着・退出・新しい招待が競合しても結果を覆さず、再戦で部屋を重複させない（2・4）。

---

### Task 1 試合と視点

**Files:** 新規 `lib/hockey/sync.ts`、`test/hockey-sync.mjs`。既存 `lib/hockey/match.ts` の createMatch と step を呼ぶ。

- [ ] 同一のサーブと反射を再現するテストを先に書く。途中で JSON を往復させても `assert.deepEqual(restored, uninterrupted)`、赤側の入力 [100,700] は台上の [420,200]、赤の得点 [0,1] は赤端末で [1,0] とする。
- [ ] `node --experimental-strip-types --test test/hockey-sync.mjs` で実装がなく失敗することを確認する。
- [ ] Sample を null または [number,number]、Rink を乱数状態付きの直列化可能な試合とする。sync.ts に `newRink(seed:number):Rink`、`advance(r:Rink,a:Sample,b:Sample,hit?:Hit):void`、`perspective(r:Rink,seat:Side):Match` を追加する。各入力で同じ8刻みを計算し、赤の入力と表示は180度回転する。
- [ ] 同じコマンドと `test/hockey-match.mjs` と `test/hockey-physics.mjs` で全件通過を確認する。

### Task 2 参加権とサーバー進行

**Files:** 新規 `lib/hockey/room.ts`、`lib/roomKinds.ts`、`test/hockey-rooms.mjs`。変更 `lib/roomHttp.ts`、`lib/roomTable.ts`、`lib/rooms.ts`、`lib/friends/types.ts`、`lib/push/types.ts`、`scripts/service-worker.js`、`test/friends.mjs`。

- [ ] storage() と roomApi で、番号参加・本人招待・誤った参加者・旧版・期限・満員・取消し・拒否・再開・非公開の識別子を検査する。更新は `assert.equal(outsider.status,403)`、`assert.equal(stale.status,409)`。両方の準備・入力が揃うまで frame は0、経過時間を超えず、重複は同じ frame、欠番・不正座標・任意得点は拒否。競合、切断、復帰、5点と退出の順序、再戦投票、関係解除・他招待を検査する。
- [ ] `node --experimental-strip-types --test test/hockey-rooms.mjs test/friends.mjs` で未対応の失敗を確認する。
- [ ] RoomKind を GameKind と hockey の和にし、roomTitles を招待・通知まで接続する。通常のゲーム列挙を保つ。既存の認証後に `createHockey(profile?:Player,invited?:Player):HockeyRoom`、`hockeySnapshot(row:Row,r:HockeyRoom,id:string,now:number):HockeySnapshot`、`hockeyRequest(db:D1Database,row:Row,r:HockeyRoom,cmd:Command,id:string,profile:Player|undefined,now:number):Promise<Response>` に振り分ける。hk:1 を入室前に照合する。
- [ ] 既存の台IDと版の条件更新を共通化する。op=rink の move は round、run、type（watch、ready、play、pause、again、quit）を持ち、play は start と samples を持つ。座標は送信前に整数へ丸めて自陣（x=0〜520、y=450〜900）に収め、サーバーでも検証。1人最大60入力、全数の再送でもリクエスト全体を2,048バイト以内にする。先頭の重複を飛ばし両列の確定分に advance を適用する。競合時は有限回再読込。約5秒の不通で一時停止し世代を切り替える。5点で既存の Finish と game.outcome を1回だけ生成する。途中の quit では勝者なしの game.outcome のみを設定し、成績なしで招待枠を解放する。同じフレンドを再び招待できることもテストする。再戦は関係と重複を条件更新で検証する。
- [ ] HockeySnapshot は hk、code、table、version、expires、game、seat、paired、round、run、status、ready、votes、rink、frame、ack（自席の受付済み位置）、elapsed（経過フレーム）、任意の opponent、invitation、finished を持つ。上記テストと `test/poker-rooms.mjs` を再実行し通過を確認する。

### Task 3 入力同期と保存

**Files:** 新規 `lib/hockey/prediction.ts`、`test/hockey-prediction.mjs`。変更 `lib/hockey/controls.ts`、`lib/hockey/records.ts`、`lib/player/records.ts`、`app/hockey/History.tsx`、`app/Results.tsx`、`test/hockey-records.mjs`、`test/hockey-results.mjs`。

- [ ] 遅延・応答喪失を再現し、`assert.equal(retry.start,previous.start)`、60件の再送も2,048バイト以内、受付後は ack から再送、停止後の未確定入力は0、予測のみの5点で結果を保存しない。会員の同一結果は1件、ゲストは0件、既存CPUの集計が変わらないことを検査する。会員の banbiyori-seat-v1 は32桁の台IDが必須、token を拒否する。
- [ ] `node --experimental-strip-types --test test/hockey-prediction.mjs test/hockey-records.mjs` で新しい検査の失敗を確認する。
- [ ] `Prediction` に `receive(s:HockeySnapshot):void`、`tick(input:Sample,hit?:Hit):void`、`packet():{start:number,samples:Sample[]}` を実装する。確定時点から最大60入力を再計算し、古い版は破棄。軸変更で解除できるよう既存 Controls のキー移動を8刻み分まとめる。
- [ ] HockeyResult.level に online を加え、履歴と集計に本人視点の別枠を設ける。上記テストを通す。画面の `test/hockey-results.mjs` は次節のビルド後に検査する。

### Task 4 入室、対戦画面、配布

**Files:** 新規 `app/roomClient.ts`、`app/hockey/OnlineArena.tsx`、`app/hockey/useOnlineRink.ts`、`test/hockey-online-browser.mjs`。変更 `app/useTable.ts`、`lib/roomResume.ts`、`app/BoardApp.tsx`、`app/Share.tsx`、`app/FriendWaiting.tsx`、`app/Friends.tsx`、`app/FriendControls.tsx`、`app/useFriends.ts`、`app/Pieces.tsx`、`app/Guide.tsx`、`app/Player.tsx`、`app/hockey/Hockey.tsx`、`app/hockey/useRink.ts`、`app/hockey/hockey.css`、`test/hockey-browser.mjs`、`test/friend-flow.mjs`、`README.md`、`android/AndroidManifest.xml`、`scripts/standalone.mjs`、生成物 `public/offline.html` と `public/sw.js`。

- [ ] 独立した2つのブラウザで番号・URL・QR案内、双方の操作、回転・中断・再開、決着、再戦、退出、ゲスト非保存をテストする。招待はテスト会員で双方の入口・通知・取消し・見送り・参加と記録、会員の保存後に再読込して復帰できること、会員切替時の遅着破棄を調べる。旧版に対して `node --experimental-strip-types test/hockey-online-browser.mjs http://127.0.0.1:8820/` で「部屋をつくる」がないことを確認する。
- [ ] roomClient に通信を分離し `LiveHockey=HockeySnapshot & {token:string}` を useTable と復帰情報に統合する。待機中だけ通常の読取りを使い、同じ形の対戦ボタン、共有、フレンド一覧から同じ OnlineArena へ遷移させる。
- [ ] useOnlineRink で Prediction と既存の描画・入力を接続する。1リクエストずつ、対戦中125ms以上、待機中は約1秒の間隔で送る。中断時は操作を解放し、両者で再開。試合終了の確認と通信不能時の帰還、退出時の後始末を実装する。結果は本人と台が一致する場合だけ保存する。
- [ ] `node scripts/shell.mjs`、Sites の `build-site.mjs`、`npm run start -- --port 8820` 後に上記のブラウザ検査と `node --experimental-strip-types test/hockey-results.mjs http://127.0.0.1:8820/`（CPU・オンラインの保存案内を含む）を通す。狭幅・横画面・WebKit・オフラインの既存ホッケー、全 node:test、`node node_modules/typescript/bin/tsc --noEmit`、`npm run lint`、`./android/build.ps1` を確認する。版は1.28.0（32）。
- [ ] マージ済みの同一ソースで公開URLと権限を保持して更新し、対象2台だけを署名照合後にデータ保持で更新する。Web同士、Android同士、WebとAndroidを別室で確認する。通信遅延と実際に確認できた範囲を報告する。

関連知見は L-036、L-037、L-040、L-108、L-527、L-571、L-591、L-775、L-901、L-1344、L-8330、L-8431、L-8500、L-8522、L-8524、L-8525。特に座席と本人の照合、世代境界、固定刻み、軸の変更と入力解除を各節の検証対象に含めた。
