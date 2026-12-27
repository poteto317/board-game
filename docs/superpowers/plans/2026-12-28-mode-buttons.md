# 対戦方法の5つのボタンを統一する Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 全6ゲームで対戦方法の5つのボタンを同じデザインにする。

**Architecture:** 通常の5ゲームと麻雀で、該当する5ボタンだけをそれぞれ同じクラスのグリッドにまとめる。表示は共通のCSS、動作は現在のボタンが担当する。

**Tech Stack:** React、CSS Grid、lucide-react、Playwright、Node.js。

**Spec:** [設計書](../specs/2026-12-28-mode-buttons-design.md)

## Global Constraints

- ボタンの順序、名前、説明、操作、無効化、待機中の回転表示は維持する。自動試験やオフライン版が使う既存のボタンクラスも維持する。
- 変更の範囲は各ゲームの対戦方法一覧の5ボタンに限定する。

## Review Focus

1. 6ゲーム全てで5ボタンの背景・枠・文字・間隔・大きさが揃い、1つだけ再度強調されるとテストが失敗する（L-164、L-180）。
2. 短い画面でも説明を読め、最後のボタンまで操作できる（L-528）。
3. マウス、キーボード、処理中の無効表示を区別する（L-401、L-412、L-058）。
4. 強さや盤サイズの実際の選択表示、別画面のアイコンや案内に一覧のスタイルが及ばない（L-792）。
5. 公開後の検証をローカル試験と別に記録する（L-204）。

### Task 1: 対戦方法の表示を統一する

**Files:** `test/room-button.mjs`、`app/BoardApp.tsx`、`app/mahjong/Setup.tsx`、`app/globals.css`、`app/solo.css`、`app/coach.css`、`app/friends.css`、`public/offline.html`、`public/sw.js`、`android/AndroidManifest.xml`。

**Interfaces:** `test/mahjong-browser-tools.mjs` の `device(width,height)` で開く。テスト内の `appearance(button)` で通常時の描画を比較する。

- [x] 既存の部屋作成テストを5ボタンの比較に広げる。幅320・390・1366pxで6ゲームを開き、各ボタンを名前で特定する。「1台で遊ぶ」の計算済みスタイルと比較し、選択属性が付かないことも確かめる。

```js
assert.deepEqual(await appearance(button),expected,tag)
assert.equal(await button.getAttribute('aria-pressed'),null,tag)
```

- [x] 8820番のローカル版で `node --experimental-strip-types test/room-button.mjs shell` を実行し、旧画面で配色や寸法の差を検出する。
- [x] 両画面で5ボタンを `.mode-list` にまとめる。ロボットを一覧に限ってlucide-reactのBotにする。個別の配色、寸法、ホバー指定を取り除き、既存の通常色を基準に共通化する。CSS Gridの `grid-auto-rows:1fr` で折り返しに合わせて高さを揃える。
- [x] Androidの版を1.20.2（24）とし、`node scripts/shell.mjs` で配布版を再生成する。上の試験と末尾に `webkit` を付けた試験、スクロール、Tab、ホバー、押下、処理待ちを確認する。
- [x] 単体テスト、型チェック、lint、Sitesビルドを通す。各対戦方法への遷移、囲碁と麻雀の設定、通信対戦、オフライン版、Android版を検証する。

## 公開後の確認

マージ後に公開版で全6ゲームの表示を再確認する。対象の版と実施結果はPR本文の「公開後の確認」に記録する。
