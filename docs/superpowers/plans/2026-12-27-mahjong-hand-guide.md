# 麻雀の手牌ガイド Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 今の自分の手牌から狙える役と、切る牌、残す組、加える牌を卓と同じ絵で示す。

**Architecture:** 卓の表示用データから、見えている牌と切れる牌を求め、今ある牌を優先して完成形を作る。採点器で成立を確かめた例だけを役別に選ぶ。手番ごとの表示と卓に戻す印は React の画面内だけに保持する。

**Tech Stack:** TypeScript、React、@kobalab/majiang-core 1.4.1、Node 22、Playwright、Sites、Android WebView。

**Spec:** [麻雀の手牌から役を目指すガイド](../specs/2026-12-27-mahjong-hand-guide.md)

## Global Constraints

- 入力は現在の自席の `View` だけ。非公開牌・未来・対局履歴・外部AIは使わない。通信、保存、既存のCPU判断、ヒントを変えない。全モードから同じ計算を呼び出す。
- 計算はガイドを開いたときだけ。見えていない枚数は上限。門前・フリテン・役なし・残りの手数・食い替え・安全牌に注意する。
- ブラウザテストは開発時に `node scripts/shell.mjs` と `shell`、オンラインと圏外起動は 127.0.0.1:8820 のビルドを使用。WebKit は `webkit` を付ける。
- 工程ごとにテストで不足を確認し、成功後に実装とテストをセットでコミット候補にする。feature の一括レビュー後に依存順でコミットする。

## Review Focus

1. 自席以外の非公開情報が結果に混入せず、席の移動・受け渡し・同期失敗・別タブ更新で古い提案が消える。
2. 採点と見本の役が合い、公開牌・赤五・鳴いた組・カンを含めて存在しない牌を足さない。
3. 役の選び分け・リーチ・鳴き・上がりの条件と案内が合い、切れる位置だけを案内する。
4. 狭い縦横画面でも全牌と次の操作を読め、印を付けても自動で打たず、戻る操作や連打で誤打しない。
5. CPUは閲覧中に止まり、対人戦の同期、既存の練習・ヒント・結果、旧版からの継続を妨げない。

---

### Task 1: 手牌を生かす組と足す牌

**Files:** 作成 `lib/mahjong/handShapes.ts`、`test/mahjong-hand-shapes.mjs`。更新 `lib/mahjong/advice.ts`。

**Interfaces:** `visibleTiles(v:View):Tile[]` から赤五を分けた残りの上限を作り、既存の `visibleCounts` と共有する。`handShapes(v:View)` は副露以外の完成形を表す牌の組を返す。`fitHand` で候補と手持ちを照合し、必要な牌、残す位置、入れ替える位置に分ける。

- [x] 白の対子、連番、七対子、国士無双、鳴き・暗槓、表示牌・鳴かれた捨て牌、赤五だけ残る形と枯れた牌の検証を先に書く。`node --experimental-strip-types --test test/mahjong-hand-shapes.mjs` で未実装の失敗を確認する。
- [x] 既知の牌の収集を共通化し、赤五と通常の五を同種4枚の枠で照合する。切る牌を残りに戻さない。加槓の返答待ちは他席の宣言牌を `v.last.tile` から1枚だけ数える。宣言者・他席・確定後の枚数を検証する。
- [x] 現在の組の数に合わせて対子・連番・3枚組を組み合わせる。役牌、断幺九、平和、対々和、染め手、三色同順、一気通貫を想定した条件と特殊形に分け、手持ちの重なりを優先して各段階の候補数を制限する。
- [x] 同じコマンドと `test/mahjong-cpu.mjs` を通し、形の計算とテストをまとめる。

### Task 2: 合法手と採点に基づく役別の進め方

**Files:** 作成 `lib/mahjong/handGuide.ts`、`lib/mahjong/handRoutes.ts`、`test/mahjong-hand.mjs`。更新 `lib/mahjong/core.d.ts`。

**Interfaces:** `handGuide(v:View)` は上がり、鳴きの返答、役の候補または補足を返す。`handRoutes(v:View,rows:Candidate[])` は役の教材、合法な打牌と位置、条件、残す牌と足す牌を区別した組、最後の牌、ほかの待ち、理由を持つ最大3案。Task 1 と既存の `assess`、`waits`、`furiten`、`shape`、`findYaku` を使う。

- [x] `node --experimental-strip-types --test test/mahjong-hand.mjs` で既知の打牌・必要牌・役と一致しない失敗を確認。隠れた山順と他家の手牌だけを変えても結果が同じか検証する。固定局面で鳴きの返答時は打牌・完成例がなく、鳴いた後にその手牌と合法手から再計算すること、他家手番は打牌がなく、リーチ後は組み替えないことも確認する。
- [x] 1枚先は合法な打牌別の待ちを網羅して採点する。遠い場合は Task 1 から合法な余剰牌を選ぶ。ロン・ツモの成立と最後の牌を確認し、役のある例に絞る。リーチの宣言、フリテン、見えない枚数、残りの手数を反映する。
- [x] ロン・ツモ可能時は最優先。鳴きの返答中は使う牌と役への影響を示す。それ以外は手番外、リーチ後、守りやすい牌、役なし、例なしを区別する。
- [x] 同じテストで副露・食い替え・同一牌のツモ・風・全例の採点と在庫・変更しない入力・実戦での計算量を確認し、提案とテストをまとめる。

### Task 3: 役を切り替えて絵で見るガイド

**Files:** 作成 `app/mahjong/HandGuide.tsx`、`app/mahjong/hand.css`、`test/mahjong-hand-browser.mjs`。更新 `app/globals.css`、`app/mahjong/Controls.tsx`、`app/mahjong/Table.tsx`、`app/mahjong/Setup.tsx`、`app/mahjong/useMahjong.ts`。

**Interfaces:** `t.show('mj-hand')` と `visibleGuideHand(t.mj,t.offline)` で画面を制御する。Task 2 の結果を `Tile`、`Modal`、`YakuDetail` で表示し、明示操作でだけ印の位置を `Rack` に渡す。

- [x] `node --experimental-strip-types test/mahjong-hand-browser.mjs shell` で入口が見つからないことを確認する。320px、横向き、PCで絵・理由・比較・詳細と戻り・選択の保持・印・連打・Esc・Androidの戻るをテストする。
- [x] ガイドを手牌そばに置き、役の読みと条件、手牌と同じ並び、切る1枚、残す組・足す枚数、見本と別の待ちを絵と記号で区別する。役別の説明と印を一緒に更新する。
- [x] ガイドの表示中はCPUを止め、閉じたら再開。受け渡し、解説、結果では入口を出さず、局面が変わると表示と印を破棄する。既存の選択・ヒントと混同しないようにする。
- [x] 再生成後に同じコマンドと WebKit で確認。操作と画面テストをまとめる。

### Task 4: 対戦中の更新と自席だけの表示

**Files:** 更新 `test/mahjong-online.mjs`、`test/mahjong-hand-browser.mjs`。必要に応じて `app/mahjong/Table.tsx`、`app/mahjong/Controls.tsx`。

**Interfaces:** `live.table`、`live.version`、`live.seat` と `live.view.seat` の一致、オンラインの接続状態と既存のローカルの失効判定を利用する。ガイドの閲覧・印付けでは対局操作を送信しない。

- [x] 実際の複数席で他家の手番、自分の手番、同期の失敗と復帰、受け渡し、別タブでの進行、解説付き練習と牌譜からの練習を検証する。機能追加前のビルドで入口がないことも確認する。
- [x] 更新時に以前の例や詳細が残る箇所があれば、自席と局面が一致する画面だけ表示するよう修正する。
- [x] `node --experimental-strip-types test/mahjong-online.mjs`、`node --experimental-strip-types test/mahjong-hand-browser.mjs` を通し、同期の回帰検証をまとめる。

### Task 5: 配布版の更新

**Files:** 更新 `README.md`、`android/AndroidManifest.xml`、再生成 `public/offline.html`、`public/sw.js`。

**Interfaces:** `scripts/shell.mjs`、既存の Sites、PC、署名付き Android の生成手順を使う。

- [x] 旧版の圏外起動で入口がないことを確認する。使い方と1.19の配布番号を更新する。
- [x] 型検査、lint、全ゲームの自動テスト、Sites ビルド後の `node --experimental-strip-types test/mahjong-hand-browser.mjs offline` と旧版からの中断対局の継続を確認する。
- [x] PC版と署名付きAPKを確認し、配布物と案内のコミットを分ける。

## 配布後の確認

マージしたソースと公開URLの配布内容を照合する。WebKit、Android 2台とブラウザの同卓で自分の手牌から提案を見て対局を続けられることを確認する。
