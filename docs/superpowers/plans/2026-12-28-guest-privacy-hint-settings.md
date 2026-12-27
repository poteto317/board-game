# ゲスト記録とヒント設定 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 6ゲームでゲストの記録を残さず、端末の設定で「ヒント」だけを切り替える。

**Architecture:** 会員の保存先は既存の Book に限定し、ゲストは対局画面と開いている学習の処理に必要な状態だけを持つ。旧データの掃除は認証から独立させる。ヒントの表示許可は全画面から同じ設定を参照する。

**Tech Stack:** TypeScript, React, Web Storage, IndexedDB, Node test, Playwright, Sites, Android WebView

**Spec:** [設計書](../specs/2026-12-28-guest-privacy-hint-settings.md)

## Global Constraints

- ゲストの端末記録は新版起動時に自動削除。会員と相手の記録、他アプリのキー・DB、設定を削除しない。サーバーの認証・部屋の寿命は現状どおり。
- ヒント初期値はON。麻雀の手牌ガイド・役一覧、解説、合法手、解答は常に従来どおり。
- Web、オフライン版、PC、Android、iOS用Webアプリで同一のコードを使う。テストは専用のブラウザ環境で行う。
- 仕様、保存と進行、旧版消去、画面、設定、配布物の責務順で対応テストと組にする。featureの指示でコミットはローカルレビュー後。

## Review Focus

1. 旧版・別タブの書き込みやIndexedDBのロック時にも、記録が復活せず再試行できる（L-056、L-476）。
2. 終了時の分析はでき、再戦後と会員切替後は以前の記録を出さない（L-1493、L-571）。
3. 部屋の復帰鍵を消しても再戦に同意でき、他の席を奪わない（L-061）。
4. 表示中・計算中のOFFと再ONで古い目印が戻らない。ヒント後の正解を自力と混同しない（L-037、L-475）。
5. 端末設定の例外、狭い画面、入力方法が違ってもスイッチと手牌ガイドを使える（L-497、L-060、L-1596）。

---

### Task 1: 対局の保存と進行中の席を会員とゲストで分ける

**Files:** `lib/resultStore.ts`, `app/useResults.ts`, `app/useTable.ts`, `lib/roomResume.ts`, `lib/mahjong/storage.ts`, `app/mahjong/useMahjong.ts`, `test/guest-records.mjs`, `test/mahjong-rooms.mjs`, `test/mahjong-study.mjs`

**Interfaces:** 既存の `activeBook()` と `roomData(room, signed): Resume` を使う。履歴取得は `loadResults()` と `recordReader()`、席は `loadRoom().resume`、ゲストの結果は空とする。

- [x] 旧版の保存データを入れたストレージを監視し、ゲストの履歴・牌譜・席を検証する。会員は別テストで本人の記録・復帰を確認する。

```js
assert.deepEqual((await loadResults()).rows, [])
assert.equal(loadSession('cpu'), null)
assert.equal(loadRoom().resume, null)
assert.deepEqual(accesses, [])
assert.deepEqual(Object.keys(roomData(live,false)).sort(), ['code','expires','game','token'])
assert.equal(ticketFor(finished.code),null)
```

- [x] `node --experimental-strip-types --test test/guest-records.mjs` で旧保存経路を検知する。
- [x] 対局データは Book がある場合だけ保存・取得。ゲストには保存失敗を出さず、通知や別タブの棋譜を取り込まない。CPU設定は局面と分ける。麻雀はゲストの中断と結果を書かず、会員は保存と結果重複防止を維持する。
- [x] 会員の roomData は inviteId を含めて現状を維持する。ゲストの roomData は5ゲームでも code、expires、game.kind、token のみに限定し、麻雀は table も持つ。席と再試行用の鍵はゲストのみメモリに限定。終局とキャンセル・期限切れ時に該当する復帰情報を消し、卓とトークンが違う応答で新しい部屋を消さない。表示中の live は再戦に使う。
- [x] `node --experimental-strip-types --test test/guest-records.mjs test/mahjong-rooms.mjs test/mahjong-study.mjs test/players.mjs` の失敗0件を確認する。

### Task 2: 現在の一局と開いている練習だけを使う

**Files:** `app/Drills.tsx`, `app/Analysis.tsx`, `app/Results.tsx`, `app/useAnalysis.ts`, `app/BoardApp.tsx`, `app/Tutorial.tsx`, `app/Player.tsx`, `app/Guide.tsx`, `app/Solo.tsx`, `app/Practice.tsx`, `app/mahjong/Finish.tsx`, `app/mahjong/Setup.tsx`, `lib/training/cache.ts`, `lib/training/dailyStore.ts`, `lib/tutorial/storage.ts`, `lib/mahjong/storage.ts`, `test/tutorial.mjs`, `test/mahjong-lessons.mjs`, `test/mahjong-study.mjs`, `test/guest-browser.mjs`

**Interfaces:** Task 1 の空履歴と既存の `localResult`, `onlineResult`, `finish` を使用。`read(key): string|null`, `write(key,value): boolean` の会員経路は維持し、ゲストの練習用メモリは `clearGuestPractice(): void` で破棄する。

- [x] ゲストで対局、投了、再生、分析、再戦、ホーム移動、教材・日課を閉じて再入場するテストを追加。会員用履歴に入らず、現在の対局だけを復習できることを確認する。

```js
assert.equal(await p.locator('.instant-replay').count(), 1)
assert.equal(await p.locator('.resumes button,.personal-best').count(), 0)
assert.deepEqual(readDone('mahjong'), [])
```

- [x] `node --experimental-strip-types --test test/tutorial.mjs test/mahjong-lessons.mjs` で旧データの参照を検出する。
- [x] 終局画面で現在の結果を安定した参照で復元し、分析とドリルは当該画面に限定する。履歴と成績にはゲストのログイン案内を出し、ログイン案内、離脱、解説、練習、ヘルプの保存文言を揃える。分析失敗と空履歴も含める。麻雀の複数局戦の局間は未終了なら mj-leave で離脱確認を行い、キャンセル時に局間へ戻れることを確認する。
- [x] ゲストの学習中だけ回答・目標・教材進捗をメモリに保持。画面を離れる時、ホーム復帰、再戦、ページ復元で以前の記録を再表示しない。会員の未同期・競合は従来どおり扱う。
- [x] 前記テストと `node --experimental-strip-types test/guest-browser.mjs` を実行し、6ゲーム・終局直後・離脱後・復習と例題、保存へのアクセスを照合する。ゲストの対局、部屋参加、練習から離れて戻る操作と pagehide / pageshow（persisted）を検証し、盤面、席、回答が復元されないことを確かめる。

### Task 3: 新版起動時に旧ゲスト記録を削除する

**Files:** `lib/player/guestCleanup.ts`, `app/GuestCleanup.tsx`, `app/BoardApp.tsx`, `test/guest-cleanup.mjs`, `test/results-storage.mjs`

**Interfaces:** `guestRecordKey(key: string): boolean` と `clearGuestRecords(): Promise<boolean>`。認証画面の外側で処理し、成功前に完了表示を出さない。Task 1・2の不読方針に依存。

- [x] 旧ゲスト保存領域とダミーの他用途データ両方を用意。拒否、部分失敗、使用中のDB、別タブ書込、再試行、会員起動も含める。

```js
assert.equal(guestRecordKey('seat-123456'), true)
assert.equal(guestRecordKey('banbiyori-player-mode'), false)
assert.equal(guestRecordKey('banbiyori-settings-v1-go'), false)
assert.equal(guestRecordKey('unrelated'), false)
```

- [x] `node --experimental-strip-types --test test/guest-cleanup.mjs` の未実装エラーを確認する。
- [x] 対局、結果、席、教材、日課、麻雀の既知のキーを列挙して削除し、専用DB `banbiyori-results` だけを削除する。処理を独立させ、他タブの旧キー通知と再起動で再確認。blocked・例外時は内容を表示せず再試行を案内する。
- [x] 単体と `node test/results-storage.mjs` で削除後のキーと別DB、会員の保存を照合し、ブロック解消後にも成功することを確認する。

### Task 4: 端末共通の設定と6種類のヒント入口を接続する

**Files:** `app/Settings.tsx`, `app/settings.css`, `app/globals.css`, `app/BoardApp.tsx`, `app/useTable.ts`, `app/Match.tsx`, `app/TutorialLesson.tsx`, `app/DrillPlay.tsx`, `app/mahjong/Controls.tsx`, `app/mahjong/Quiz.tsx`, `app/mahjong/Lessons.tsx`, `app/Guide.tsx`, `test/hint-settings.mjs`

**Interfaces:** `useHintsEnabled(): boolean` は端末で共有する許可を返す。 `Panel` に `'settings'` を加え、既存の `useHint(pos, enabled)`、効果音の `enabled`, `toggle`、Modalと接続する。

- [x] ON、OFF、再読込、再ON、他タブ、書込拒否、狭い画面、キーボード、遅いWorkerと戻る操作をテスト。解説と麻雀の手牌ガイドはOFFでも操作する。

```js
assert.equal(await p.getByRole('switch',{name:'ヒント'}).getAttribute('aria-checked'),'false')
assert.equal(await p.locator('.hint-button,.hint-card,.mj-advice').count(),0)
assert.equal(await p.getByRole('button',{name:'手牌ガイド'}).count(),1)
```

- [x] `node --experimental-strip-types test/hint-settings.mjs` で設定が存在しないことを確認する。
- [x] ヘッダーの歯車から開く設定を既存の色と配置に合わせる。`banbiyori-hints` は `off` のときだけ無効。効果音は従来キーを使用し、書込拒否時は端末への未保存を知らせる。
- [x] 各ヒントのボタンと案内・盤上表示に設定を適用し、非表示時に計算と提示を解除する。既に見たヒントの使用判定はその問題の採点まで維持する。手牌ガイドと答えの表示は独立させる。
- [x] 6ゲームと2種の教材・問題で上記テストを実行し、押し間違い、ヒントの残像、着手、手牌ガイドの欠落がないことを確認する。問題でヒント使用後に別タブでOFFにしても「ヒント正解」と数え、対人麻雀でもOFFでガイドの印を付けられることを確認する。

### Task 5: 既存の保存・学習・通信テストを新しい境界で検証する

**Files:** `test/member-book.mjs`, `test/player-flow.mjs`, `test/player-login.mjs`, `test/solo.mjs`, `test/results-online.mjs`, `test/mahjong-fixture.mjs` および `test/` 直下の旧ゲスト保存に依存した画面テスト（分析、棋譜、成績、教材、解説、ヒント、練習、麻雀）。

**Interfaces:** テスト専用の `memberBook(page)` で独立した仮の本人と保存・読込を用意する。実際のゲスト検証にこの仕組みは使わない。製品にはテスト入口を作らない。

- [x] 既存の保存依存テストで失敗を確認し、期待値を会員の保存とゲストの非保存に分ける。実際のログイン・別人・ログアウトと連携するケースはローカルサーバーで検証する。

```js
assert.equal(await page.locator('.player-button.personal').count(),1)
assert.equal(await guest.locator('.past-opponent,.play-record').count(),0)
```

- [x] 棋譜を準備するテストは本人用の保存形式で用意し、同じ検証を会員モードで維持。ゲストは投了後の復習、再戦、未終了の部屋は同じ文書内のホームから復帰可能、終局・再読込・履歴復元時は復帰不可、タブ・オフラインの分離を検証する。
- [x] `node --experimental-strip-types test/player-flow.mjs`、`node test/results-online.mjs`、`node --experimental-strip-types test/mahjong-online.mjs` と関連ブラウザテストで本人だけに記録が残ることを確認する。

### Task 6: 更新版を端末とWebに届ける

**Files:** `README.md`, `android/AndroidManifest.xml`, `public/offline.html`, `public/sw.js`。生成元は `scripts/shell.mjs`。

**Interfaces:** Task 1〜5を含む同じシェルをWeb、Android、PCで配布する。

- [x] 旧シェルを使ったテスト用プロファイルで `assert.equal(await page.locator('.resumes button').count(),0)` が更新前に失敗することを確認する。
- [x] READMEの利用案内と検証方法、Android 1.20（22）を更新し、`node scripts/shell.mjs` で生成物を更新する。
- [x] Nodeの単体テスト、`npx tsc --noEmit`、`npm run lint`、Sitesビルド、Chromium・WebKitの更新とオフライン、PC単体版、署名済みAPKと指定済み2端末で確認する。失敗は直して再検証する。

レビュー済みの責務ごとにテストと一緒にコミットし、PRとチケットを結ぶ。マージした内容で既存の公開範囲を維持し、Webの起動と設定・対局を再確認する。
