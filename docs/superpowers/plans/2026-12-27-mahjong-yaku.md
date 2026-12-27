# 麻雀の役一覧 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 対局中でも麻雀の役の揃え方を卓と同じ牌の絵で調べられるようにする。

**Architecture:** 静的な教材を検索・結果対応の関数と組み合わせる。閲覧用のダイアログを卓の上に載せ、対局状態を変更せずに見本の表示だけを切り替える。

**Tech Stack:** TypeScript、React、@kobalab/majiang-core 1.4.1、Node 22、Playwright、Sites、Android WebView。

**Spec:** [麻雀の役一覧と牌の見本](../specs/2026-12-27-mahjong-yaku.md)

## Global Constraints

- アプリの43項目と別枠のドラ・赤ドラ・裏ドラ。採点、進行、通信、保存形式は維持する。新しい外部画像・依存は不要。
- Web・PWA・Android・PCで同じ機能を使う。本人に既に見えている牌だけを見本と比較する。
- テストは各工程で先に失敗を確認し、成功後に責務ごとの対象を確定する。feature の一括レビュー後に依存順でテストと一緒にコミットする。
- ブラウザテストはローカルの 127.0.0.1:8820 を使う。開発中は `node scripts/shell.mjs` の後に `shell`、WebKit は `webkit`、圏外再起動は `offline` を付ける。

## Review Focus

1. カンを含む手と特殊な待ちでも見本が有効で、最後の一枚と対象の役・翻数が合う。
2. 役名の表記差や結果の風牌名から該当の解説にたどり着ける。
3. 狭い画面や横向きでも全牌と操作を確認でき、詳細から戻っても検索条件と閲覧位置を失わない。
4. 戻る操作や連打で選択中の牌を切らず、受け渡し中や解説中の非公開情報を表示しない。
5. オンラインで他席が打つ間も同期し、比較欄に古い手牌や他人の手牌が残らない。

---

### Task 1: 採点と一致する役の資料

**Files:** 作成 `lib/mahjong/yaku.ts`、`lib/mahjong/yakuExamples.ts`、`test/mahjong-yaku.mjs`。

**Interfaces:** 既存の `tiles(text:string):Tile[]` と `score(r:Round,seat:Seat,ron?:Tile):Win|null` を使う。教材は `Yaku`（役名、読み、条件、狙い方、門前の翻数、鳴きの可否・翻数、見本、最後の一枚、注目する組）とし、`catalog:Yaku[]`、`findYaku(name:string):Yaku|undefined`、`filterYaku(query:string,filter:Filter):Yaku[]` を提供する。

- [x] `test/mahjong-yaku.mjs` に設計書の役名を独立に列挙し、`assert.equal(catalog.length,43)` と各見本の全牌数、同一牌上限（各色の通常の五は3枚、赤五は1枚。通常の五4枚・赤五2枚が検出できること）、和了牌、実際の役・翻数、鳴きで下がる6役（三色同順、一気通貫、混全帯幺九、混一色、純全帯幺九、清一色）の両方の翻数の照合を書く。風・三元牌、ひらがな、半角カナ、通称、複合検索条件、該当なしも固定する。
- [x] `node --experimental-strip-types --test test/mahjong-yaku.mjs` が未実装のため失敗することを確認する。
- [x] 牌の組を既存の牌表記で定義する。順子・刻子・カン・対子・特殊形、ツモとロン、最後の牌および状況を区別する。画面側とテストが同じ完成形を使う。
- [x] 役名と翻数の分類、読みと別名の正規化、絞り込み、結果名との対応を実装し、同じコマンドを通す。資料と単体テストを一つのコミット候補にする。

### Task 2: 絵で探せる一覧と詳細

**Files:** 作成 `app/mahjong/{YakuGuide.tsx,YakuExample.tsx,yaku.css}`、`test/mahjong-yaku-browser.mjs`。変更 `app/mahjong/{Setup.tsx,useMahjong.ts}`、`app/globals.css`。

**Interfaces:** Task 1、`Tile`、`Faces`、`nextDora`、`Modal` を使い、`YakuGuide({close,hand}:{close:()=>void;hand?:Pick<Hand,'tiles'|'draw'|'melds'>})` と結果用の詳細表示を提供する。

- [x] `node --experimental-strip-types test/mahjong-yaku-browser.mjs shell` で麻雀選択後の「役一覧」が見つからない失敗を確認する。全43件と読み、表示された SVG 牌名と資料の一致、絞り込み解除、完成形から「あと1枚」に切り替えて最後の1枚だけ減り、同じ牌とカンの4枚が残ること、天和は配牌のみ、白・發・中の全種類、ドラだけでは上がれない表示、数え役満、戻る操作、スクロール位置、ドラの別枠、幅320px・横向き・PCのはみ出しを検証する。
- [x] 選択画面に `mj-yaku` を追加し、翻数別の一覧、初心者・鳴き・門前・役満フィルターと検索、基本形・用語・ドラの図解を作る。三元牌は白・發・中を全て絵にし、ドラだけでは上がれないことと数え役満の扱いを明記する。詳細では組の切れ目、役の要点、最後の牌を印と文で示す。完成形と「あと1枚」を切り替え、後者では和了牌の位置だけ空欄にする。天和は配牌をそのまま示す。
- [x] 組の単位で改行し、既存のダイアログ上で検索中も戻れるようにする。CSS を共通スタイルに読み込む。上記テストを Chrome と WebKit で通し、一覧と表示テストを同じコミット候補にする。

### Task 3: 卓からの参照と自分の手牌の比較

**Files:** 変更 `app/mahjong/{Table.tsx,Setup.tsx,Finish.tsx,table.css}`。作成 `test/mahjong-yaku-table.mjs`、変更 `test/mahjong-online.mjs`。

**Interfaces:** `t.show('mj-yaku')` と既存の `useMahjong(blocked:boolean)`、`session.match.round` または `live.view.own` の公開中の自席分のみを Task 2 へ渡す。局結果は `Tally` から役・加点の説明を直接開く。

- [x] `node --experimental-strip-types test/mahjong-yaku-table.mjs shell` で卓の入口が無い失敗を確認する。選択中の手牌・副露の表示、CPU待ちの停止と再開、解説の前後、1台の受け渡し、結果からの遷移、Escape・長押し・連打での誤打防止を検証する。
- [x] 部屋で他席が捨てた後に閲覧中の自席だけ正しく更新され、閉じても操作が送信されない検証を `node --experimental-strip-types test/mahjong-online.mjs` に加える。
- [x] 共通卓の上部に入口を置く。公開中の自席の牌と副露だけを表示し、受け渡し・解説・結果・無効時は渡さない。結果の役は名前が対応した場合に詳細を開けるようにする。
- [x] ビルド後に上記2本を通す。卓の変更と対局テストを同じコミット候補にする。

### Task 4: 配布版への同梱

**Files:** 更新 `README.md`、`android/AndroidManifest.xml`、再生成 `public/offline.html`、`public/sw.js`。

**Interfaces:** `scripts/shell.mjs` と既存の Web、署名付き Android、単一 HTML の生成手順を使う。

- [x] 旧配布版では圏外で一覧を開けないことを確認し、役一覧の使い方と配布バージョンを更新する。
- [x] `node scripts/shell.mjs` と Sites ビルド後、`node --experimental-strip-types test/mahjong-yaku-browser.mjs offline` と卓テストを実施する。旧版の中断対局が継続できることを確認する。
- [x] 型検査・lint・既存のゲームと麻雀の回帰テストを通す。生成物とバージョンを合わせて配布用コミット候補にする。

## 配布後の確認

マージ時のソースとビルドを照合し、公開URL、Android 2台、PC版、WebKitの圏外起動を確認する。
