# 解説付き練習 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 全5ゲームのCPU対戦で、実際に指した双方の手を一手ずつ理解できるようにする。

**Architecture:** CPUが手と選択方法を一緒に返す。練習中は確定した一手の前後を保持して対局を止め、純粋関数で作った解説と盤を表示する。既存の対局・記録・位置表示を共有する。

**Tech Stack:** TypeScript、React、Web Worker、chess.js、Node.js、Playwright、Android WebView

**Spec:** [解説付き練習の設計](../specs/2026-12-27-move-coach.md)

## Global Constraints

- Web、ホーム画面追加、Androidで同じコードを使う。外部の生成AI・追加の通信・新しい依存は不要。
- 通常CPU戦の難易度・合法手・選択順を維持。CPUと人の手を取り違えず、座標は既存の図形表示に変換する。
- 授業用の局面を決め打ちしない。強さ3段階と先後、9・13・19路に対応する。練習中断枠を分け、結果は「練習」に集計する。
- 適用する知見はL-037、L-108、L-408、L-470、L-164、L-180、L-7743。各工程では対応するテストを先に失敗させてから成功に変える。feature の指定によりレビュー後に各責務の実装とテストを組み合わせてコミットする。

## Review Focus

1. 易しい設定の無作為選択と時間切れで、読みを完了したと説明しない（1）。
2. 同じ手番が続く自動パス、両者のパス後の再開、終局手の説明を飛ばさない（2・3）。
3. 解説中の再読込・連打・戻す・遅い応答で二重に進めない（2・4）。
4. 後手の反転盤、ピン留めされた駒、コウや特殊手で、図と適用結果を一致させる（3・4）。
5. 通常CPU戦と棋譜練習を残したまま開始・終了し、保存と勝率を混ぜない（2・4・5）。

---

### Task 1: CPUの選択方法

- [x] `test/coach-cpu.mjs` で初手、唯一の手、即勝ち、防御、パス、乱数と探索打切りを再現し、`node --experimental-strip-types --test test/coach-cpu.mjs` で未実装の失敗を確認する。
- [x] `lib/cpu/decision.ts` に `Method` の定義・検証と `Decision={move:Action;method:Method;reply?:Action}` を置く。`lib/cpu/search.ts` で完了した深さだけを記録し、同ディレクトリの `reversi.ts`、`gomoku.ts`、`go.ts`、`royal.ts` の各ルートで選択した分岐を返す。
- [x] `lib/cpu/engine.ts` の `decide(pos:Position,level:Level,options?:Options):Decision` を `choose` からも呼ぶ。`worker.ts` は要求の `coach` が真のときだけ Decision を返す。同一乱数・時間条件で手が一致することと、既存の `test/cpu.mjs` を確認する。

### Task 2: 進行と保存

- [x] `test/coach-session.mjs` に5種の先後、停止、戻す、再戦、投了、パス、地の指定・再開・合意、通常戦と独立した復元の失敗例を追加する。
- [x] `lib/coach/session.ts` で `Note={before:Position;move:Action;actor:Side;method?:Method;reply?:Action}` と停止状態を定義。`lib/local.ts` に `Local.coach?:{note?:Note}`、`startCoach(kind:Kind,n:GoSize|undefined,cpu:Opponent):Local`、`continueCoach(t:Local):Local` を追加。初期盤開始（line.start なし）・practice=true とし、中断キー、再開表示と復元、再戦・設定変更では coach を先に判定する。`localTurn` の第4引数の選択方法、適用後の確定手、入力者を保持する。地の印だけは停止しない。解説中は CPU 思考と入力を拒否。再戦時はモードを継承し、戻すと解説を解除する。
- [x] `lib/player/suspended.ts` の中断枠に `banbiyori-coach-v1-<kind>` を追加。盤を重複保存せず停止フラグと選択方法、完了した読みの返しがあればその一手を保存し、棋譜をたどって直前局面を再構成。形式不正・キーの取り違いを拒否し、`test/players.mjs` と上記テストを通す。

### Task 3: 実際に指した手の解説

- [x] `test/coach-stones.mjs` と `test/coach-royal.mjs` で実際の一手、特殊手、終局、目印の位置に対する失敗を確認する。既存の例題も検証に使用する。
- [x] `lib/coach/explain.ts` の `explain(note:Note,after:Position):{title:string;detail:string;why?:string}` に判定を集約し、`method` を初心者向けに言い換える。推奨手を再計算しない。
- [x] `lib/coach/stones.ts` はオセロの返した石と角・合法手、五目の列と五つ目、`lib/coach/go.ts` は囲碁の石の連結・呼吸点・コウ・地の確認を判定する。
- [x] `lib/coach/royal.ts` はチェスと将棋の駒・取り・チェック・詰み・成り・特殊手・狙える場所を判定する。反則になる反撃を確定的に案内しない。図の印を実際の手と照合し、両テストを通す。

### Task 4: CPU対戦への統合と画面

- [x] `test/coach-browser.mjs` で各ゲームから起動し、着手と停止、前後比較、説明中の入力拒否、CPUの選択方法、後手、継続、再読込、連打、ヒント、終局、通常戦を実際に操作する。未実装の失敗を確認する。
- [x] `app/cpuTurn.ts` の Worker と代替計算を同じ決定形式にそろえ、キャンセル済みの応答を破棄。`app/useTable.ts` に開始・続行と独立した中断枠を追加。ゲストでも解説付き練習は同じ圧縮形式を使う。
- [x] `app/BoardApp.tsx`、`app/Solo.tsx` でゲーム選択と通常CPU設定から入れる `coach` パネルに、説明・強さ・先後・盤サイズ・再開・上書き確認を用意。独立した設定（やさしい、先手、9路）を使い、通常の設定と盤サイズを保存し直さない。同じゲームの3枠を異なるキーと名前で再開し、終了後の設定変更も解説付き練習に戻す。`app/Results.tsx` の練習の集計説明を更新する。
- [x] `app/Coach.tsx` と `app/coach.css` を作り、`app/globals.css` から読み込む。`app/Match.tsx` で解説カードに手数・着手者・影響・CPUの理由・次の操作を表示。既存の `movePlaces`、`PlaceText`、`Diagram` で同じ位置を表示して比較する。実際に読んだ返しの例は仮の一手として盤とともに別表示する。連打とキーリピートに注意し、解説中に通常の盤・地の確認・宣言が動かないようにする。
- [x] `node scripts/shell.mjs` とWeb版のビルドで新しいWorkerとオフライン画面を用意してから、Workerが代替計算を使わずDecisionを返すことを確かめる。両ブラウザで320px幅・横向き・PCのはみ出し、矢印操作、オフライン、アカウント、遅延応答・失敗・戻す、同一ゲームの3枠の再開、終局後の練習への1件記録と設定変更、強い・後手・19路の通常設定が解説付き練習で変化しないことを検証する。

### Task 5: 配信と回帰検証

- [x] `README.md` に起動と記録、検証方法を追加。`android/AndroidManifest.xml` を1.16（18）に更新。`node scripts/shell.mjs` で `public/cpu-v1.js`、`public/hint-v1.js`、`public/review-v1.js`、`public/offline.html`、`public/sw.js` を再生成し、生成物の変更を確認する。
- [x] 既存と新規の単体テスト、対局・ヒント・練習・オフラインのブラウザーテスト、型検査、lint、WebとAPKのビルドを通す。アプリ内の同梱ファイルをWeb版と照合する。
- [x] マージ後に実行するAndroid実機テストを準備し、通常の対局データを使わないことを確認する。

## マージ後の確認

同じURLと公開範囲でWeb版を更新し、ブラウザーで起動と対局の動作を確認する。接続済みのAndroid 2台で更新インストールし、普段の対戦記録から隔離した領域で各ゲームの解説を検証する。
