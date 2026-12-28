# ポーカーの弱点分析と重点練習 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 本人のポーカーの対戦と練習をテーマ別に分析し、弱点に絞った復習を一度の操作で始められるようにする。

**Architecture:** 既存のCPU分析に成功した時点でテーマ別の判断数と問題だけを取り出す。画面では安定した対戦の集計と更新される練習記録を組み合わせて優先度を決め、問題の配列を既存のラウンドに渡す。

**Tech Stack:** TypeScript、React、CSS、Node.js 22.13以降、Playwright、既存のWeb・PWA・Androidの配布手順。

**Spec:** [設計書](../specs/2026-12-28-poker-focus-design.md) と [チケット #30](https://scrum-board-ajs5phscdq-an.a.run.app/items/30?project=25)

## Global Constraints

- 1.24以降の本人のCPU戦とオンライン記録、1.25の通算練習結果が対象。遊び方は混ぜない。分母は本人の選択だけ。既存の512回の試算、採点、ゲストの記録なしを維持する。
- 新たなAPI、端末保存、外部AI、勝敗・チップの変更、グラフと毎日メニューの拡張は行わない。1.26.0で配布する。
- 既存の知見を確認した。対象・所有者は L-035,472,8500,8510、保存と失敗は L-001,002,051,1263,8509、非同期は L-037,467,469,653,665、画面は L-499,693,792、検証・配布は L-064,065,167,191,7674,7820,8508 に従う。
- アプリのルートで実行する。タスク別に赤から緑までを確認し、各段階の変更内容を控える。コミットは後続の commit-ja で責務別に、対応テストを含めて行う。

## Review Focus

1. 勝ちや候補のないハンド、強制の先払いだけのハンドを含めても、選択機会だけが分母に入る。
2. 壊れた練習記録・別タブからの競合は実戦と練習で除外範囲が異なる。本人が2番席でも混入しない。
3. 通算101回を超えた問題と、過去に自力正解してからヒントを使った問題も正しい回数と優先度になる。
4. 追加分析と順位変更の最中に始めた一周の中身、遊び方の切り替え先、選択中のテーマを乱さない。
5. ゲスト、狭い端末、オフラインでも例題が使え、弱点や履歴の誤表示がない。

---

### Task 1: 判断の分類と対戦単位の集計

**Files:**
- Create: `lib/poker/topics.ts`
- Modify: `lib/poker/pack.ts`, `app/poker/Pack.tsx`（空の初期値と各ページの結合）
- Test: `test/poker-topics.mjs`, `test/poker-pack.mjs`

**Interfaces:**
- Consumes: `legal(v)`, `analyze(game)`, `exercises(record,game,findings)`。
- Produces: `classify(v:View):Topic`、`handTopics(record:PokerResult,game:Replay,findings:Finding[]):HandTopics`。Topicは exchange、pressure、opening、response、closing、middle。HandTopicsはrecord、テーマごとの判断数counts、テーマとExerciseの組spots。Batch.handsはHandTopics[]。既存のitemsは練習順を維持する。

- [x] **Step 1** 本人視点の実データで `assert.equal(h.counts.middle,2)`、`assert.equal(h.spots.length,4)`。半額の前後・全額、全ステージ、先払いだけ、悪手なし、勝敗、本人以外の手、途中例外と中断を検証する。
- [x] **Step 2** `node --experimental-strip-types --test test/poker-topics.mjs test/poker-pack.mjs test/poker-review.mjs` で分類が未実装のため失敗を確認する。
- [x] **Step 3** 設計の順に判定する。読込成功分の本人の全判断を数え、各悪手候補の手数に対応するテーマを付ける。フレームや相手の札を保持しない。1件ごとに壊れないスナップショットを発行する。Packの通知でも前ページのhandsと今回のhandsを連結する。8件と追加1件の集計が9件であることを確認する。
- [x] **Step 4** 同じコマンドで既存の順序、スキップ、分類を確認する。型チェックも通す。

### Task 2: 既存の記録から本人の証拠を読み取る

**Files:**
- Modify: `lib/poker/practice.ts`, `lib/poker/pack.ts`, `app/poker/Pack.tsx`, `app/poker/Drill.tsx`
- Test: `test/poker-focus-source.mjs`

**Interfaces:**
- Consumes: `activeBook()`、`practiceKey(item)`、`readTrack(raw)`、Task 1が保持するExercise。
- Produces: `handConflict(id:string):boolean`、`practiceEvidence(item:Exercise):Track|'blocked'|undefined`。undefinedは新規、blockedは集計も出題もしない。Batch.conflictsに読込前に発見した成績・手順の競合数を持ち、ページ結合で足す。

- [x] **Step 1** `assert.equal(practiceEvidence(item),'blocked')` をゲスト・破損・競合で試す。対戦一覧にある手順が読み取り前に競合で失われても成績のみ・破損数に入らないこと、別席、別手数、取得不能、初回誤答と訂正、通算と直近100回を比較する。
- [x] **Step 2** `node --experimental-strip-types --test test/poker-practice.mjs test/poker-focus-source.mjs test/players.mjs test/guest-records.mjs` で読み取り関数の不足を確認する。
- [x] **Step 3** 競合判定を既存の保存可否判定と共有する。scanで各読込前の競合を確認し、認証中のBookだけから検証済み記録を参照する。未練習と破損を区別する。従来のprogressの意味は維持する。
- [x] **Step 4** 同じコマンドで確認する。書き込み前後でも誤った練習を復元しない。HandDrillでも競合で出題できないと案内し、「悪手候補なし」にしない。後の実ブラウザで単独の練習の競合を再確認する。

### Task 3: テーマごとの根拠と復習順

**Files:**
- Create: `lib/poker/focus.ts`
- Test: `test/poker-focus.mjs`

**Interfaces:**
- Consumes: Task 1のHandTopics・Topic、Task 2の読み取り関数。純粋計算にはテスト用の読み取り関数も渡せるようにする。
- Produces: `focusReport(hands:HandTopics[],variant:Variant,read=practiceEvidence,conflict=handConflict)`、型FocusReportとFocusGroup、`practiceSet(group:FocusGroup):Exercise[]`、`mix(report:FocusReport):Exercise[]`。レポートに全体とテーマの内訳、再挑戦、除外数を含める。

- [x] **Step 1** `assert.deepEqual(practiceSet(group).map(x=>x.finding.step),[1,2,3])` と通算内訳、割合の分母、訂正後の優先度、直近の自力正解、過去に解いた後の再挑戦、同一ハンドの重複・別ルール、破損と全問解決を試す。2ハンド以上で出る各誤りを検証する。テーマAが再挑戦1・2と未挑戦3、次のテーマBが未挑戦4〜6なら混合は[1,2,3,4,5]。走査後の成績や手順の競合はハンドごと除き、練習の競合なら実戦を残して全問・再挑戦・解決から除く。
- [x] **Step 2** `node --experimental-strip-types --test test/poker-focus.mjs test/poker-pack.mjs test/poker-drill.mjs` で不足を確認する。
- [x] **Step 3** 設計どおりテーマごとに実戦の判断数、悪手候補、異なるハンドの集合、代表的な誤りと練習の内訳をまとめる。4・3・2・0点の最大値だけを1ハンド1テーマに付ける。表示の優先順と一周の出題順を分け、既存配列を変更しない。
- [x] **Step 4** 同じコマンドで優先順位・最大5問・全問・再挑戦・混合・対象なしを検証する。

### Task 4: ポーカーの問題一覧で分析と練習を往復する

**Files:**
- Modify: `app/poker/Pack.tsx`, `app/globals.css`
- Create: `app/poker/Focus.tsx`, `app/poker/focus.css`, `test/poker-focus-browser.mjs`

**Interfaces:**
- Consumes: Task 1のBatch、Task 3のレポート、`PokerRound`、`schedule`、`usePlayer`。
- Produces: `PokerPack({focus=false}:{focus?:boolean})`、`PokerFocus` から `begin(items:Exercise[])` を呼ぶ。focusは初期表示を指定する。

- [x] **Step 1** 既存のメンバー用ヘルパーで両ルールの手順と練習結果を用意する。 `assert.equal(await pack.getByRole('button',{name:'弱点分析',exact:true}).count(),1)` から切り替え、数値、テーマ、重点練習と訂正・自力正解の即時反映、件数、混合と再挑戦を確かめる。一つのハンドの同じ誤り2件だけでは代表傾向を出さず、別ハンドに同じ誤りがあって初めて出す。個別の札・金額・答えは表示にも読み上げ名にも含めない。8件を超えた追加と残りすべて、途中開始・切替・破損・候補なしも試す。
- [x] **Step 2** `node --experimental-strip-types test/poker-focus-browser.mjs http://127.0.0.1:8820/ pack` をローカルビルドで実行。入口がなく失敗することを確認する。
- [x] **Step 3** 走査結果と遊び方を保持したまま分析と通常問題を切り替える。選択テーマをIDで保持し、順位と再挑戦数、代表傾向、練習と実戦の根拠、着眼点、状況別の案内を表示する。ボタンはキーボードでも操作できるようにする。走査は8件単位で発行し、残りすべての選択時だけ自動で継続する。1件ずつの進捗も更新する。
- [x] **Step 4** サイトを再ビルドして同じ試験と従来のpoker-drill-browserを通す。回答でCPU分析が再実行されないことを確認する。

### Task 5: ホーム・ポーカー・成績の入口と本人ごとの動作

**Files:**
- Modify: `app/Weakness.tsx`, `app/poker/Setup.tsx`, `app/Results.tsx`, `test/poker-focus-browser.mjs`, `test/poker-drill-sync.mjs`。レイアウトは必要に応じて `app/poker/focus.css` に限定する。

**Interfaces:**
- Consumes: Task 4のPokerPack、StudyGames、既存のWeaknessLink。
- Produces: `WeaknessLink` で `kind="poker"` を指定できる。ホームから選択できる。

- [x] **Step 1** `assert.equal(await shelf.locator('.result-game.poker').count(),1)` と各入口、他ゲーム、ゲストの保存なし、別人・非0席・2タブ競合・同期後の復元に加えて、対戦競合がある単独の練習で「悪手候補なし」にならないことを試す。
- [x] **Step 2** `node --experimental-strip-types test/poker-focus-browser.mjs http://127.0.0.1:8820/` でホームの未対応を確認する。
- [x] **Step 3** 既存の弱点分析画面とポーカーのメニュー、成績に接続する。ポーカー選択中は他ゲーム用のグラフと毎日の説明を出さない。
- [x] **Step 4** 再ビルドして同じ試験、同じURLで `test/poker-drill-sync.mjs`、Chrome 320・390・1366pxとWebKitで検証する。

### Task 6: 使い方と配布物

**Files:**
- Modify: `README.md`, `app/Guide.tsx`, `app/poker/Guide.tsx`, `android/AndroidManifest.xml`, `public/offline.html`, `public/sw.js`, `test/poker-focus-browser.mjs`。

**Interfaces:**
- Consumes: 手順、上記の各入口と検証結果。
- Produces: 1.26.0（Android versionCode 30）、更新済みのWeb・PWAと単体版。

- [x] **Step 1** ゲストの試験に `assert.match(guide,/ポーカーの弱点分析/)` と例題動作を加える。現状の不足を確認する。
- [x] **Step 2** ヘルプ・遊び方・READMEに判定の目安、練習の数え方、除外対象を記載し、版を更新する。`node scripts/shell.mjs` とSitesのビルドを実行する。
- [x] **Step 3** `node node_modules/typescript/bin/tsc --noEmit`、lint、全単体テスト、ブラウザ試験、前版からの更新とオフラインでの両例題を確認する。ログと画面で合否を確認する。

## マージ後の配布確認

マージ後に同じmainからWeb版とAndroidを更新する。公開URLと実機2台で照合し、弱点別の練習とオンライン対戦の確認結果をチケット #30 に記録してから、最後の完了条件を確認する。
