# ポーカーのハンド再生とCPU分析 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 履歴に残る本人の情報から両ルールのハンドを1手ずつ再生し、改善案を示す。

**Architecture:** 本編と共通の進行・精算に本人用の記録を通して局面を復元する。選択直前の局面から端末内で選択肢を同じ乱数列で比較し、履歴画面でのみ表示する。

**Tech Stack:** TypeScript, React, Node test, Playwright, Sites/D1, Android WebView

**Spec:** [設計書](../specs/2026-12-28-poker-replay-design.md)

## Global Constraints

- 2〜6人、テキサスホールデムと5カードドロー。ログイン中のCPU戦・通信対戦のみ。ゲスト、解説付き練習、1台交代は対象外。
- 山札・相手の非公開札・相手名・認証情報を再生用に保存しない。旧成績は維持。外部AIも新規依存も使わない。
- 320px幅から。スマホ・PC・Web・Androidの共通部品を使う。
- 各タスクは失敗を確認後に実装し、再実行で成功を確認。feature の順序に従いコミットは全タスクとレビュー後に責務別に行う。
- 参照した知見は L-027、L-8500、L-463、L-037、L-403、L-470、L-580、L-191、L-8472、L-8499、L-8480、L-107、L-7723、L-684、L-130、L-1020、L-7681。情報の権限と失敗経路、規則の共用、非同期処理の寿命、再現性と説明を試験する。

## Review Focus

1. ブラインドだけで勝負が確定しても開始時には相手の札や場を見せない（1）。
2. 6人が大量に交換し、自分の捨て札が後の相手に回っても再生できる（1）。
3. 旧クライアントと同時に保存しても同じ成績1件を残す（2）。
4. 支払い上限を超えるサイドポットが大きくても自分の取り分に含めない（3）。
5. 分析中に閉じてほかのハンドに移ったとき前の処理を止める（4）。

---

### Task 1: 本人用の手順と再生

**Files:** 作成 `lib/poker/progress.ts`, `lib/poker/replay.ts`, `lib/poker/result.ts`。変更 `lib/poker/{round,model,records}.ts`。試験 `test/poker-replay.mjs`。

**Interfaces:** `deal`, `step`, `bet`, `award` を共用。公開手順 `Tape`、`capture(r:Round,seat:number,result:PokerResult):Tape|undefined`、`replay(data:unknown,expected?:PokerResult):Replay|null`。Replay は `{frames:View[], moves:(Move|null)[]}`、frames[0] が開始、i手目は frames[i-1] から frames[i]。相手の手は null、公開された内容・交換枚数を公開ログから表示。自動終局だけは操作0手・開始と結果の2画面。

- [x] 実戦との全手照合 `assert.deepEqual(frames.at(-1).result,round.result)`、`assert.equal(frames[0].shown.filter(Boolean).length,0)`。全席、各街、降りた本人、0・5枚交換、再利用、ブラインド終局、壊れた席・札・金額・順番・精算・過剰フィールドで `assert.equal(replay(bad),null)`。
- [x] `node --experimental-strip-types --test test/poker-replay.mjs` が未実装で失敗。
- [x] 初期Position・手番・公開・交換済み・精算を progress に共通化し、本番は山札、再生は公開された札から引く。私有の Round.beforeDraw はコピーして交換前に記録。成績型と検査を result へ抽出。
- [x] 版1のTapeに成績、席、親、開始点、本人の初期札と必要な交換後の札、場、公開された相手の最終札、操作列を限定。上限1024手。合計は人数×1000点。実戦の合法手と精算で検証。
- [x] 同じ試験と `test/poker-round.mjs test/poker-bet.mjs test/poker-payout.mjs` が成功。

### Task 2: ハンドごとの保存と同期

**Files:** 変更 `lib/poker/{records,room}.ts`, `lib/player/{records,api}.ts`, `app/poker/usePoker.ts`。試験 `test/poker-records.mjs`, `test/poker-sync.mjs`, `test/poker-rooms.mjs`。

**Interfaces:** 1のcapture, replayを使う。`PokerSnapshot.replay?:Tape`、`recordResult(r:PokerResult,tape?:Tape):boolean`、`readReplay(r:PokerResult):Replay|null`。成績キーは従来通り、`banbiyori-poker-v1-replay-` + id は revision 0 でのみ追記。

- [x] 重複、旧成績だけの場合、不正値、同期拒否、ログイン前後を検査。通信の開始・途中・終局・再取得・再戦で `assert.equal(guest.replay,undefined)`、`assert.deepEqual(member.replay.hand,ownInitial)`、非公開キーなし。
- [x] `node --experimental-strip-types --test test/poker-records.mjs test/poker-rooms.mjs test/poker-sync.mjs` の新しい検査が失敗。
- [x] CPUは終了時の本人、サーバーは終了時の認証済み参加席だけに作成。成績の保存は再生記録の欠損に左右されない。入力・同期・閲覧の各境界で検証し、保存時は同一ユーザーの成績と手順を一括処理の中で照合する。古い部屋の未知の交換前の札は復元しない。
- [x] 同じ試験と `test/guest-records.mjs test/players.mjs` が成功。

### Task 3: 自分の判断の比較

**Files:** 作成 `lib/poker/odds.ts`, `lib/poker/review.ts`。変更 `lib/poker/coach.ts`。試験 `test/poker-review.mjs`。

**Interfaces:** 1の直前ViewとMove、本人の初期札（交換後は現在の手札との差から捨て札を判定）を使う。`review(v:View,actual:Move,initial?:number[]):Generator<void,Advice>`。Advice は `{actual:Estimate, best:Estimate, gap:number, threshold:number, mistake:boolean, reason:string}`、Estimate は `{move:Move, cost:number, net:number}`。相手の手と強制支払は対象外。

- [x] 勝ち確定で降りる、完成役を崩す、交換0〜5枚と選択順、レイズの額、交換前の賭けは本人と相手の交換を経由、交換後の賭けは現在の手札で再交換なし、引き分け、僅差、返金、サイドポットを固定。`assert.equal(royalFold.best.move.key,'call')`、`assert.equal(keep.best.move.cards.length,0)`。未知の札・実際の結果だけを変えた評価は `assert.deepEqual(a,b)`。
- [x] `node --experimental-strip-types --test test/poker-review.mjs` が未実装で失敗。
- [x] 合法なコールかチェック、フォールド、半ポットを目安に上下限内に収めた増額、実際の額、交換は32通りを比較。固定シードで未知札を標本化し、同じ試行の候補にだけ共通の乱数列を使う。ドローは交換前の賭けでは本人と相手に通常CPUの交換を行い、交換後は現在の手札で勝負。交換順、既知の捨て札と再利用を考慮。賭けは相手が払える範囲でコール後の精算。tiers/splitを使い追加支払だけ差し引く。
- [x] 512回を基準に小分けし、候補間の平均差が判定幅（2点、現ポットの5%、対になった差の標準誤差の3倍のうち最大）を超えるときだけ悪手候補。閾値以下と直後で false / true を検証。費用・受取見込みや残す組み合わせを比較に即して説明。
- [x] 同じ試験と `test/poker-cpu.mjs` が成功。

### Task 4: 履歴・手順操作・分析表示

**Files:** 作成 `app/poker/{Felt,Replay,Review}.tsx`, `app/poker/replay.css`, `test/poker-history.mjs`, `test/poker-history-scenes.mjs`。変更 `app/poker/{History,Table,Showdown}.tsx`, `app/globals.css`, `test/poker-browser.mjs`, `test/friend-flow.mjs`。

**Interfaces:** 2のreadReplayと3のreview。`PokerPast({r})` から `ReplayDialog({game:Replay,mode:'steps'|'review',close:()=>void})`。卓と精算はFelt、Standingsを共用。

- [x] ChromeとWebKitで新旧両方の履歴、誤ったデータ、実戦後の再読込、閉じて別ハンド、分析0件、分析から直前への移動、前後、最後、折り返し、ゲスト・別人へ切替を検査。`assert.equal(await page.locator('.pk-replay .pk-seat').count(),6)`。フレンドで両席の本人の札を確認する。
- [x] ローカル8820番で `node --experimental-strip-types test/poker-history.mjs` が未実装で失敗。
- [x] 履歴の表示分だけを判定。先頭・前・次・最後・スライダー、本人の選択から分析への移動、操作前後、追加額・本人の交換札・残高・精算を表示。履歴から対戦は操作できない。
- [x] 分析タブは表示中の1件だけを分割実行し閉鎖・切替で中止。悪手候補を優先し、自分の全判断に手番号・実手と提案・金額か札の絵・理由と前提、平均差と判定の目安を表示。閾値の両側で判定と表示を照合。処理中・失敗・機会なし・大差なしを区別。
- [x] 同じ試験をPCと320px、WebKitで成功させ、`node --experimental-strip-types test/friend-flow.mjs poker mixed` と既存ポーカー対戦の回帰を確認。

### Task 5: 配布と互換性

**Files:** `README.md`, `app/Guide.tsx`, `android/AndroidManifest.xml`、`scripts/shell.mjs` の生成物。既存のビルド・検証手順を使う。

**Interfaces:** 1〜4を含むWeb、PC単体、Android 1.24.0 (28)。

- [x] 旧版のバージョン・オフライン出力に新規実装が含まれないことを確認。
- [x] READMEに記録対象、旧履歴の制限、試算条件と検証手順を明記。Androidの版を更新。
- [x] `node node_modules/typescript/bin/tsc --noEmit`、`npm run lint`、既存・追加単体試験、`node scripts/shell.mjs`、Sitesビルドとブラウザ試験が成功。
- [x] PC単体版を開き、AndroidのAPK・配信用アセットとの一致を確認。

## マージ後の配布確認

レビュー・PR・マージ後の同じ版でWebの既存URL・公開範囲、PC、Android両端末の署名・更新・起動・対戦を照合。実機の個人成績はテストに使わない。
