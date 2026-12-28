# エアホッケー Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1人または2人ですぐ打ち合え、5点先取の試合を最後まで遊べるゲームを追加する。

**Architecture:** 固定時間刻みで進む競技の状態を描画と分ける。入力を論理座標へ変換し、Reactの試合画面が競技・Canvasと停止を管理する。アカウントには完了したCPU戦の結果だけを書く。

**Tech Stack:** TypeScript、React 19、Canvas 2D、Web Audio、Node.js 22.13以上、既存のPlaywrightとAndroid WebView。

**Spec:** docs/superpowers/specs/2026-12-29-air-hockey-design.md

## Global Constraints

- 既存8種の通信ゲーム用 GameKind と部屋の手続きは変えない。CPUは既存の Level（easy、normal、hard）を使う。同じ端末の2人対戦と練習では記録しない。外部サービスや新規依存を足さない。
- 対戦開始までは共通のメニュー。縦は手前、横は左が青。1点ごとに仕切り直す。ユーザーが明示的に再開するまで一時停止を保つ。
- Web、Android（1.27.0、31）、PWA、PC単体版を同じ実装から作る。公開先、公開範囲、APKの署名を維持する。
- 作業は専用ブランチで行い、各単位の変更とテストを組にする。featureの規約に沿ってコミットは検証・レビュー後に下記の依存順で行う。

## Review Focus

1. ゴール角や壁への押し付けでパックが抜けたり停止したりしない。Task 1と2。
2. 指2本と別ボタンを同時操作しても制御を奪わない。Task 3。
3. ドラッグ中の縦横切替、通知、タブ復帰で意図しない得点や移動を生まない。Task 3と5。
4. 決着フレームが複数表示されても保存1件。ゲスト、未完、教材は0件。Task 4と6。
5. 表紙・盤面と操作説明が小画面、キャッシュ更新、オフラインで欠けない。Task 5と7。

知見　入力 L-527・L-522・L-408、座標 L-1378・L-8330・L-927、停止 L-580・L-108・L-1211・L-762、試験 L-167・L-204・L-7568。

---

### Task 1: 盤の物理

**Files:** lib/hockey/physics.ts、test/hockey-physics.mjs

**Interfaces:** Point={x:number,y:number}、Body=Point & {vx:number,vy:number}、Side=0|1（0が青）、Field={puck:Body,pads:[Body,Body],solo:boolean}、Targets=[Point|null,Point|null]。field():Field、integrate(f:Field,targets:Targets,speeds:[number,number],hit?:Hit):Side|undefined。Hitは接触の位置・強さ・種類を伝える。返り値は得点側。

- [x] 中央の完全通過と入る直前、ポスト内外、上下左右の反射、接近時と離れる時、斜めの打撃、最高速での両陣の衝突、壁との挟まりをテストする。例 `assert.equal(integrate(throughTop,still,speeds),0)`。
- [x] `node --experimental-strip-types --test test/hockey-physics.mjs` で実装前の失敗を確認する。
- [x] 幅520、高さ900、ゴール半幅104、パック半径19、マレット半径36。1/240秒ごとに速度制限付きでマレットを動かし、相対速度の法線成分を使って跳ね返す。端の壁からポストまで連続した当たり判定にする。パックの速度は毎秒1450以下。
- [x] 同じコマンドで境界値、長い反復でも有限値かつ盤外逸脱なしを確認する。
- [x] この単位を「パックとマレットの衝突とゴールを判定する」として記録対象にする。

### Task 2: CPU、試合、操作練習

**Files:** lib/hockey/cpu.ts、match.ts（同ディレクトリ）、test/hockey-cpu.mjs、test/hockey-match.mjs

**Interfaces:** CPUはaim(f:Field,level:Level,random:()=>number):Pointと難度別の速度と判断間隔を提供。Mode=Level|'duo'|'lesson'。createMatch(mode:Mode,random?:()=>number):Match、step(m:Match,targets:Targets,hit?:Hit):void。MatchはField、mode、score:[number,number]、phase（ready、play、goal、over）、lesson（0、1、2）、待ち時間、得点側、CPUの次の判断に必要な状態を持つ。外部の停止中はstepを呼ばない。

- [x] 同じ入力で再現できる乱数で反射予測、弱・中・強の移動と反応、相手陣への移動禁止を検証する。試合は `assert.deepEqual(m.score,[5,4])` で停止、同点からの連続得点禁止、失点側への配球、遅い球と横往復の再サーブ、教材の各段階の成功と失敗を検証する。
- [x] `node --experimental-strip-types --test test/hockey-cpu.mjs test/hockey-match.mjs` の実装前の失敗を確認する。
- [x] CPUは自陣に来る球の到達点を予測し、遠い球は守り、近い球は後ろから狙う。初回は両方向に配球可能、得点後は失点側、決着後は何度進めても同じ状態。教材はField.solo=trueで赤を描画と衝突から外し、無人のゴール中央への直進もテストする。移動、接触、相手ゴールの順。段階ごとにパックをセットし直す。
- [x] 前記の試験と固定乱数の連続対戦で自動得点や行き詰まりを確認し、強さを調整する。
- [x] CPUと試合進行を別々の責務としてテストと記録する。

### Task 3: 入力と座標

**Files:** lib/hockey/controls.ts、test/hockey-controls.mjs

**Interfaces:** logical(x:number,y:number,wide:boolean):Point は盤面上の0〜1の座標を変換。Controls はモード、指のIDとキーを管理し、targets(f:Field,wide:boolean):Targets と clear():void を提供する。

- [x] `assert.deepEqual(logical(0.25,0.5,true),{x:260,y:675})`、タッチ位置補正、指が交差した場合、同じ側の余分な指、片指の解除、複数マウスボタン、キーの斜め移動、CPU側の操作禁止をテストする。
- [x] `node --experimental-strip-types --test test/hockey-controls.mjs` で失敗を確認する。
- [x] 縦は(x,y)、横は(y,1-x)に論理寸法を掛ける。両手の矢印とWASD、マウス主ボタン、タッチを管理。主ボタンを離した移動イベント、キャンセル、キャプチャ喪失は該当IDだけ解放する。
- [x] 同じテストで初期化直後と中断後に `assert.deepEqual(input.targets(f,true),[null,null])` を確認する。
- [x] 入力と座標をテストと記録する。

### Task 4: 成績の検証と保存

**Files:** lib/hockey/records.ts、lib/player/records.ts、test/hockey-records.mjs

**Interfaces:** HockeyResult={id:string,at:number,level:Level,blue:number,red:number}。validHockeyEntry(e:Entry):boolean、saveHockey(r:HockeyResult):boolean、readHockey():HockeyResult[]、hockeySummary(rows:HockeyResult[],level?:Level):Summary。

- [x] `assert.equal(validEntry(fiveToFive),false)`。4対5、5対0を受け付け、追加属性、ID違い、無効な日時・強さ・得点、再送の上書きを拒否。ゲスト、失敗、重複、同じ強さと別の強さの混在を検証する。
- [x] `node --experimental-strip-types --test test/hockey-records.mjs` で失敗を確認する。
- [x] 既存のactiveBookに banbiyori-hockey-v1- と32桁の試合IDで保存する。更新時に他の記録キーを変えない。有効な完了結果だけを新しい順に読み、強さ別と全体の勝率を計算する。
- [x] 同じ試験でownerの読書きと未保存時の戻り値を確認する。
- [x] 保存と検証をテストと記録する。

### Task 5: 競技面とゲーム一覧

**Files:** lib/hockey/clock.ts、test/hockey-clock.mjs、app/hockey/ の Art.tsx、Hockey.tsx、Arena.tsx、draw.ts、useRink.ts、hockey.css、app/BoardApp.tsx、app/useTable.ts、app/Solo.tsx、app/Tutorial.tsx、app/globals.css。test/hockey-browser.mjs、test/mahjong-browser-tools.mjs、test/daifugo-online.mjs、test/japanese-layout.mjs、test/mahjong-browser.mjs、test/offline.mjs。

**Interfaces:** HockeyArt()、HockeyCard({open,disabled})、Hockey({initial,close,blocked,sound})。初期画面は対戦方法、CPU、練習の3種類。ArenaはModeと再戦・変更・終了のコールバックを受ける。useRinkはCanvasへの描画、入力の生存期間、停止・再開を管理し、画面に必要な点数・局面を渡す。新規試合ごとに別のキーで作る。

- [x] 旧版のビルドで `node --experimental-strip-types test/hockey-browser.mjs` を実行し、`assert.equal(await p.locator('.game-card').count(),10)` が失敗することを確認する。操作での複数指、上下左右の画面、停止、再開、途中終了、決着、再戦、3段階の操作練習、CPU一覧と教材一覧の導線も検証する。
- [x] `node --experimental-strip-types --test test/hockey-clock.mjs` で、30・60・120fpsで同時刻・同入力の位置と速度の一致を実装前後で確認する。固定刻みの繰越分を保持するClockを使い、待ち時間や得点表示中を含め中断期間の時間を足さない。
- [x] ドラッグ中の回転、通知の重なり、タブを隠して戻る操作を再現する。再開前の停止と入力の破棄を確認。動きを減らす指定があるときは残像と接触の装飾を抑え、同じ試合結果になることを確認する。
- [x] Canvasに盤と道具を描き、外枠の発光、色付きのポストとゴール、接触、残像を実装する。静的部分は寸法が変わるまで再利用。効果音は既存の設定を参照する。タッチ制御は盤面だけに限定。
- [x] requestAnimationFrameで実時間を累積して固定刻みに渡す。resize、フォーカス喪失、表示切替、通知やログイン状態による遮蔽、戻る、Escで入力を破棄し、安全に停止する。キーのリピート、停止ボタンの連打が再開や終了に届かないこともテストする。開いている間は通常の盤面への操作を渡さず、終了時に購読を解除する。
- [x] 共通Modalを使う設定と試合画面を作る。難度選択はLevelPickerを再利用し、練習はやり直し可能にする。既存の表紙数検証を10枚に更新する。
- [x] `node scripts/shell.mjs` とWebビルド後、ローカル8820番で上記テスト、引数webkitとoffline、画面320px・390px・横長・PCでの実操作と画像を確認する。各試験で `assert.deepEqual(errors,[])`。
- [x] 描画、実行制御、画面、各入口を依存順に記録する。

### Task 6: 結果の連携

**Files:** app/hockey/History.tsx、app/hockey/Arena.tsx、app/Results.tsx、app/results.css、test/hockey-results.mjs。

**Interfaces:** HockeyPast({r:HockeyResult})、ResultBookのScopeにhockeyを追加。CPU対戦のみ表示する。

- [x] `node --experimental-strip-types test/hockey-results.mjs` でテスト用アカウントの対戦結果がまだ無いことを確認する。実試合終了後の1件、再戦による追加、ゲスト・未終了・練習・2人で0件、強さ絞り込み、他ゲーム切替を検証する。
- [x] 完了時に同じ試合IDで1回保存し、同期中と未保存を区別する。合計、強さ、対戦履歴に反映する。部屋・弱点分析・解説付き練習の対象に加えない。
- [x] 再ビルドし同コマンドで `assert.equal(await p.locator('.past-game.hockey').count(),1)`、未保存時の表示を確認する。
- [x] 集計と試合結果の表示をテストと記録する。

### Task 7: 配布物と回帰

**Files:** README.md、android/AndroidManifest.xml、public/offline.html、public/sw.js。実際に変わる同梱資産だけを対象にする。

- [x] `node scripts/shell.mjs`、`node scripts/standalone.mjs`、`npm run build`、Androidのビルド。PC単体版とオフライン版に競技面が含まれることを実行で確認する。
- [x] `npx tsc --noEmit`、`npm run lint`、既存のNode自動試験一式と新規試験、CPU・教材・成績・既存手番ゲーム・PWA更新の回帰を確認する。エラー0件。操作と版、検証の方法・制限を記す。

配布後の確認は [#32](https://scrum-board-ajs5phscdq-an.a.run.app/items/32?project=25) で追跡する。レビュー・PR・統合後に同じ版をWebと許可済みのAndroid端末へ反映し、公開URLと実機で起動と操作を再確認してから完了にする。
