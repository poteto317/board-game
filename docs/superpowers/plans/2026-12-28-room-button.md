# 「部屋をつくる」の通常表示を揃える Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 6ゲームで対戦方法を開いた時の選択済みという誤解をなくす。

**Architecture:** 5ゲームと麻雀の対戦方法は、部屋作成と1台対戦に同じ `.mode` を使う。部屋作成だけに適用する配色を外す。

**Tech Stack:** CSS、React、Playwright、Node.js。

**Spec:** [設計書](../specs/2026-12-28-room-button-design.md)

## Global Constraints

- 文言、配置、アイコン、タップ領域、通信と対局の挙動を維持する。新しい選択状態を作らない。
- 変更は共通スタイルとその検証、同じ内容を届ける配布物に絞る。

## Review Focus

1. スマホの狭い幅でも補足を読める（L-528）。
2. マウスを外すと通常色に戻り、キーボードの枠は残る（L-401、L-412）。
3. 待機中は従来の無効化と読み込み表示を維持する（L-058）。
4. 囲碁の盤サイズと、麻雀の設定後の確定操作は区別できる（L-164）。
5. 配色の上書きが戻れば検証が失敗する（L-180）。

### Task 1: 通常時の配色を揃えて配布する

**Files:** `app/globals.css`、`test/room-button.mjs`、`public/offline.html`、`public/sw.js`、`android/AndroidManifest.xml`。

**Interfaces:** `test/mahjong-browser-tools.mjs` の `device(width,height)` で開く。ボタンの計算済みスタイルを取得するテスト内関数 `appearance(button)` で背景・文字・アイコン・説明を比較する。

- [x] 画面幅320pxとPC幅で全6ゲームを開き、見出しで2つの操作を特定する。検証の中心は次の比較とする。

```js
assert.deepEqual(await appearance(room),await appearance(shared))
assert.equal(await room.getAttribute('aria-pressed'),null)
```

- [x] ローカル版を8820番で起動し、`node --experimental-strip-types test/room-button.mjs shell` で変更前の背景色・文字色の不一致を確認する。
- [x] `app/globals.css` の `.mode.online` と `.mode.online small` の2規則だけを削除。Androidの版を1.20.1（23）に更新し、`node scripts/shell.mjs` で配布用HTMLとサービスワーカーを生成する。
- [x] 同じ試験と末尾に `webkit` を付けた試験が通ることを確認する。PCでホバー、Tabフォーカス、処理待ちを確かめる。囲碁のサイズ選択と麻雀の確認画面を維持する。
- [x] Nodeの全単体テスト、`node node_modules/typescript/bin/tsc --noEmit`、`npm run lint`、Sitesビルドを通す。ローカルで通常・日本の盤ゲーム・麻雀の通信試験を実行する。PC幅のWeb版とAPKを検証する。

## 公開後の確認

マージ後に公開したWeb版で全6ゲームの通常表示を再確認する。実施状況はPR本文の「公開後の確認」に記録する。
