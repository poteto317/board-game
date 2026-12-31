# リバーシの上級拡張と強さの再配分 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 旧3戦略を維持してLv.1、35、70に置き、Lv.71〜100を含む全100段階を実対局で確かめて公開する。

**Architecture:** 純粋な探索とID解釈をゲームと実験で共有し、測定コードと結果は配信物から分離する。前回までの採用履歴を固定し、今回の予備・検定・総当たりを独立に実行し、検算した台帳と順位だけを生成する。

**Tech Stack:** TypeScript、React、Node.js 22.13以上、node:test、worker_threads、Playwright。

**Spec:** [中級・上級と新しい対戦相手](../specs/2026-12-31-reversi-masters-design.md)

## Global Constraints

既存の3戦略・v1の挙動・他ゲーム・公開範囲を維持する。v2の従来区分はhard固定。1手ごとの選択、通常初期盤面、先後、パス、再現可能な探索量を守る。各タスクで失敗を再現してから実装し、同じテストを再実行する。実装と対応テストを同じ責務にまとめ、コミットは開発フローのコミット段階で行う。

## Review Focus

- 盤の端から隣の行へ回り込む反転、強制パス、空きのある終局、探索打ち切り（1）
- 1手ごとの抽選、両端と切替点での丸め、色や候補の順で変わる乱数（2・3）
- 相手1種類だけの改善、1組未合格、直接対決の不合格、前回結果の不正な転用（4）
- 過去の設定・戦績の欠落と未公開IDの混入、生成結果への自己依存（2・4・5）
- Workerの旧応答、最強への到達、端末幅、練習からの再開（5）

知見は L-458・L-1763（履歴と各入口）、L-589・L-942・L-7533（独立した検算と依存方向）、L-8505・L-8508・L-8589・L-8590（乱数、当時の成績、再検定、時計）を反映する。

### Task 1: 新しい探索

**Files:** 作成 `lib/cpu/reversiBits.ts`、`lib/cpu/reversiEval.ts`、`lib/cpu/reversiExpert.ts`、`test/reversi-expert.mjs`。
**Interfaces:** `expertMove(pos:Position,stage:number,random:()=>number):Decision`。段階は0から。盤面を変更しない。

- [x] 合法手・反転を標準の `legal`、`play` と両色で比較。終盤では `assert.equal(scores.find(s=>s.to===move.to).value,scores[0].value)`。唯一手・パス・探索打ち切りもテスト。実装前の失敗を確認。
- [x] 盤面を32ビット単位で扱う探索、局面に応じた機動力・隅・辺・石の評価、手の順序付け、探索結果の再利用、深さと局面数の制限、終盤の読み切りを実装。必要なら予備測定で探索設定を調整。
- [x] `node --experimental-strip-types --test test/reversi-expert.mjs` で合法手、反転、石差、予算と再現性が一致することを確認。

### Task 2: 戦略IDと対局

**Files:** `lib/cpu/reversiProfile.ts`、`lib/cpu/reversiLevels.ts`、`lib/cpu/engine.ts`、`scripts/reversi/match.mjs`、`test/reversi-expert.mjs`、`test/reversi-levels.mjs`。
**Interfaces:** `masterIndex(id:string):number` は正規の `v2-N` のみを解析し、`masterMove(pos:Position,n:number,random:()=>number):Decision` をゲームと実験で使う。実験の `duel` は先後2局の結果0・1・2を返す。条件付け用に候補側の手数別選択を指定できるようにする。

- [x] `assert.deepEqual(profileStrength('v2-4096'),{level:'hard',reversiId:'v2-4096'})`、負数・先頭ゼロ・未公開値の拒否、半々の切替前後、v1と基準3種類の不変性をテスト。
- [x] ID解析、公開済みIDの受理、抽選と探索の呼び出しを分離。片側のみ条件を指定した場合も、相手、同じ手数の別の乱数、パスに影響させない。予備計測用の対局に実時間と固定時計を使えることを確認。
- [x] `node --experimental-strip-types --test test/reversi-expert.mjs test/reversi-levels.mjs test/reversi-policy.mjs` が通ること。対局速度・得点から設定の範囲を選ぶ。

### Task 3: 予備測定と試行の構成

**Files:** `scripts/reversi/sampling.mjs`、`pilot.mjs`、`batches.mjs`、`parallel.mjs`、`test/reversi-ladder.mjs`。
**Interfaces:** `contrast(low:string,high:string)` は換算係数と抽選の組を返す。先後各60手の探索設定の切替回数を二項係数で重み付けする。通常試行は係数1。 `runBatch(task)` は指定範囲だけ対局して度数を返す。

- [x] 二項分布の端、近い確率、逆順、異なる区間、試行と役割の分離を検査。既知の得点関数で `assert.ok(Math.abs(conditional*mass-unconditional)<1e-12)`。先後、相手、スレッド数を替えて照合する。
- [x] 4,096の整数分子から差の正負別に重みを正確に作り、偏りのない整数抽選と一様な手数の並べ替えで選択する。通常の着手と条件付きの着手の結果を分ける。区間ごとの8相手と候補を実測し、予備得点から区間の目標数に合わせて抽出する。
- [x] `node --experimental-strip-types --test test/reversi-ladder.mjs` と小規模再対局。予備と確認で異なる系列を使い、試行ごとに比較可能なことを確認。

### Task 4: 確認対局、採用、公開用データ

**Files:** `scripts/reversi/league.mjs`、`rating.mjs`、`verify.mjs`、`publication.mjs` と新しい順位用の検証・集計モジュール、前回分の保管先、`results/`、`lib/cpu/reversiOrder.ts`、`reversiCatalog.json`、`test/reversi-{rating,ladder,levels}.mjs`。
**Interfaces:** `league.mjs` で予備→順位固定→検証→総当たり→生成→検算・再対局を実行。`publication(data,direct)` 相当の検算で `{source,catalog,csv}` を返す。

- [x] `assert.equal(threshold,16000)`、不足した組や1相手依存、最強の直接対決未合格、相手の配分不整合、古い系列・公開IDの欠落を拒否するテストを作成。既存IDの入れ替えと再開も通す。区間の順位は各区間内の実測値で照合し、Lv.35と70の片側の予備成績が欠けた例、相手群の流用、境界IDの重複や欠落を拒否すること。
- [x] 旧版証拠を保存し、第3回から試行する。同じ比較でのみ継続し、新規の組は新しい系列を割り当てる。第4回の新規比較は32,000、継続比較は元の合格線と試行系列になることを、隣接比較と最高位の直接対戦のそれぞれでテストする。全8相手と各1相手を除いた8通りを同時判定。最高位の対「強い」は別の検定で確認する。
- [x] 実対局で全99組と最高位の直接対戦が合格するまで、試行追加や未合格候補の再選定を行う。先後9,900局の独立総当たりを記録。今回のIDと従来の公開履歴から台帳を作り、入力の度数からCSVと配布順を再生成。Bが1でない実例でCSVの換算後得点差がB×条件付き平均差に一致し、条件付き勝敗が実戦での通常得点率に使われていないことを検算する。
- [x] `node --experimental-strip-types scripts/reversi/league.mjs check scripts/reversi/results` で全合格、`replay` で実測をサンプル照合。別実装による検算、実時計での対戦、`assert.deepEqual(['easy','normal','hard'].map(id=>order.indexOf(id)+1),[1,35,70])` を確認。

### Task 5: 選択、互換性、配布

**Files:** `app/ReversiLevelPicker.tsx`、`app/solo.css`、`test/reversi-levels-browser.mjs`、`test/reversi-levels.mjs`、`README.md`、`scripts/reversi/README.md`、生成する `public/` のWorkerとオフライン画面。
**Interfaces:** `reversiAt(100)` で最強、旧ボタンは `reversiRank` で実際の位置を参照。

- [x] 旧台帳、旧戦略、Worker有無と旧Worker、再戦、登録データ、練習、履歴の回帰テストを先に実行。最高位への操作後に `await value(100)`、強いは `await value(70)` とする。
- [x] 最強への操作と表示を追加し、狭い幅で見切れないようにする。対局条件、順位の意味、成績、今後の検証方法を記録。
- [x] `node scripts/shell.mjs`、`node scripts/standalone.mjs`、`node --experimental-strip-types test/reversi-levels-browser.mjs public`（WebKitも実行）、公開範囲、型検査、lint、公開版と手元限定版の全テスト、`npm run build` を通す。配布Workerで全レベルを照合。

## 実装後の手順

検証後、責務ごとにコミットし、レビュー、マージ、公開サイトへの反映、公開内容の照合、カード完了、知見の更新まで進める。
