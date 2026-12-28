# ジグソーの画像生成とアルバム Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 絵のボタンを選び、ログインした人が1度押すと新しい画像を1枚生成し、その人のアルバムから再び遊べるようにする。

**Architecture:** 既存の本人確認を使う同一オリジンのPOSTを追加する。D1の条件付きINSERTで上限と重複を判定し、サーバーだけが画像APIを呼ぶ。プレイ画面には従来どおりPictureを渡す。

**Tech Stack:** TypeScript、Vinext、Cloudflare D1、Drizzle、OpenAI Images、React、WebView、Playwright。

**Spec:** [追加設計](../specs/2026-12-28-jigsaw-generation-design.md)

## Global Constraints

- 既存の初期絵3枚、端末内だけの読み込み、手動の指示コピー、対戦6ゲーム、ゲストの記録方針を維持する。サイトの公開範囲は変えない。
- 課金上限と公開先の鍵を実データで試すために利用者の本人情報を偽装しない。テスト時は一時DBと模擬応答を使う。実運用の鍵は対象のAPI組織からSitesのシークレットへ直接設定し、配布物にもログにも含めない。
- コミットは実装・検証、責務とローカルのレビューが済んでから、タスク内の責務ごとに対応するテストとまとめる。

## Review Focus

1. 登録済みの本人だけが生成・閲覧・削除でき、ログアウトと応答の競合でも画像を他人に見せない（L-463）。
2. 日本時間0時の境界、同時実行、二重送信、失敗と削除を含め1人3回、全体10回の上限を守る（L-1230、L-1014）。
3. 自由入力・端末画像・個人情報を送信せず、外部応答や鍵を漏らさず、異常時に自動再送しない（L-029、L-752、L-753）。
4. 作った絵を保存・再利用でき、初期絵・オフライン・手動の作成も維持する。実APIの結果と代替試験を区別する（L-059、L-640）。

### Task 1: 本人別のアルバムと回数制限

**Files:**
- Modify: `db/schema.ts`, `drizzle/meta/_journal.json`
- Create: `drizzle/0004_jigsaw_art.sql`, `drizzle/meta/0004_snapshot.json`, `lib/jigsaw/album.ts`, `lib/jigsaw/store.ts`
- Test: `test/jigsaw-store.mjs`

**Interfaces:**
- Consumes: `storage()` が実際の移行SQLを適用する。引数のownerは本人確認済み内部ID。
- Produces: `Design={subject:string,style:string}`, `Entry=Design & {id:string,created:number}`, `Album={pictures:Entry[],left:number,busy:boolean,enabled:boolean}`。型はalbum.tsで定義し、サーバー処理を含めない。
- Produces: `albumStore(db:D1Database,owner:string)` が `list(enabled:boolean,now:number):Promise<Album>`, `reserve(entry:Entry):Promise<boolean>`, `finish(id:string,jpeg:string|null):Promise<boolean>`, `read(id:string):Promise<string|null>`, `remove(id:string):Promise<boolean>` を返す。

- [x] **Step 1** `node --experimental-strip-types --test test/jigsaw-store.mjs` で未実装による失敗を見る。実際のSQLiteで同一ID、同時操作、3・10回上限、日付変更、保存12枚、削除権限、中断後の復帰を検証する。
  `assert.equal((await other.read(id)),null)`、`assert.equal((await mine.list(true,midnight)).left,3)`、`assert.equal((await mine.list(true,now)).left,0)`。
- [x] **Step 2** 所有者、操作UUID、開始時刻、題材、画風、状態、画像の列を追加し、`node node_modules/drizzle-kit/bin.cjs generate --name jigsaw_art` を実行する。既存のSQLとスナップショットに差分がないことを確認する。
- [x] **Step 3** 条件付きINSERTで日界・保存件数・同時実行を扱う。失敗と削除でも日次消費は元に戻さず、古い未保存記録は7日以降に整理する。画像は本人を毎回限定して読み書きする。
- [x] **Step 4** Step 1 の試験を再実行して全件成功を確認する。

### Task 2: 画像生成と本人用API

**Files:**
- Create: `app/api/jigsaw/route.ts`, `lib/jigsaw/api.ts`, `lib/jigsaw/generate.ts`
- Modify: `cloudflare-env.d.ts`
- Test: `test/jigsaw-api.mjs`, `test/jigsaw-worker.mjs`

**Interfaces:**
- Consumes: Task 1の型と保存処理、既存のauthorize、readPayload、promptFor、inspectImage。
- Produces: `generate(key:string,design:Design,send:typeof fetch):Promise<string>` が正方形JPEGのbase64を返す。`jigsawApi(request:Request,db:D1Database|undefined,user:{userId:string}|null,key?:string,send?:typeof fetch):Promise<Response>`。
- Produces: `POST /api/jigsaw`。JSONで `{op:'list'}` はAlbum、`{op:'make',id,subject,style}` と `{op:'open',id}` は `{jpeg:string}`、`{op:'remove',id}` は `{ok:true}`。失敗は `{error:string}`。

- [x] **Step 1** `node --experimental-strip-types --test test/jigsaw-api.mjs` で未実装による失敗を見る。偽造・ゲスト・余分なキー・別人・上限・未設定なら `assert.equal(calls.length,0)`。同じDBを別セッションで開き、同じ本人はキーを外した後でも一覧と画像を取得でき、別人は取得も削除もできないことを検証する。同じお題を2回作ると別々に保存し、`assert.equal(calls.length,2)`。空白のみの鍵は予約も送信も0件、末尾改行の鍵は除去して送る。200のnull・配列・data欠落は出力異常として予約を失敗で終了し1回消費する。不正画像、時間切れ、クレジット不足でも自動再送・秘密の露出がないことを確認する。
- [x] **Step 2** 既存プレイヤーの権限とオリジンを照合。IDはUUIDと許可リストだけ。予約前にOPENAI_API_KEYをtrimして空値なら無効にする。予約成功時に限り固定のHTTPS宛てにWorkerで自動転送を止めるredirect:'manual'と3xxの拒否を指定し、Images APIで gpt-image-2.6-flare、1024角、JPEG、medium、標準フィルター、1枚を要求する。90秒以内で打ち切り、サイズと形式を検査してから保存する。失敗は安全なエラーに置き換える。
- [x] **Step 3** Step 1 の試験と `node node_modules/typescript/bin/tsc --noEmit` に成功する。既存のデータを破棄せずビルド済みのローカルD1に未適用のSQLだけを適用して権限チェックを確認する。`node test/jigsaw-worker.mjs` で実際のWorker、D1と模擬応答を使い、画像の往復とリダイレクト拒否、同時要求を検証する。

### Task 3: 新規作成、アルバムと各端末からの利用

**Files:**
- Create: `lib/jigsaw/client.ts`, `app/jigsaw/Studio.tsx`, `app/jigsaw/Options.tsx`, `app/jigsaw/Album.tsx`
- Modify: `app/jigsaw/{Jigsaw,Artwork}.tsx`, `app/jigsaw/usePicture.ts`, `app/jigsaw/jigsaw.css`, `app/BoardApp.tsx`, `app/Guide.tsx`, `app/useTable.ts`, `app/Share.tsx`, `android/src/jp/banbiyori/game/MainActivity.java`, `README.md`, `public/offline.html`, `public/sw.js`
- Test: `test/jigsaw-studio.mjs`, `test/jigsaw-assets.mjs`

**Interfaces:**
- Consumes: Task 2の4操作、既存のPlayerとPicture、端末内画像の選択と配置。
- Produces: `Studio({tag,initial,select,removed,close})`、初期画面は `'make'|'album'`。選択で保存元IDを付けたPictureを親に渡す。削除時は選択中の同じIDだけを解除する。

- [x] **Step 1** `node --experimental-strip-types test/jigsaw-studio.mjs` でログイン後の入口がない失敗を見る。320・390・1366pxでお題・画風の選択後に `assert.equal(generations,0)`、失敗でも消費する旨の事前表示、確定の連打と生成中の変更禁止、`assert.equal(generations,1)`、同一画像の再選択、ダウンロード、削除確認、上限、切断、古い応答、本人変更、ゲストへの案内を試験する。
- [x] **Step 2** ログイン専用の作成とアルバム、本人確認ヘッダー付きの通信、表示用画像の検証を実装する。送信前に残り回数と送信・保管内容を示す。生成中の再送を防ぐ。AndroidとPCのログイン先は公式の公開サイトに固定し、既存のWebログインに戻り先を渡す。外部を開くのは本人の操作時だけ。
- [x] **Step 3** ヘルプとREADMEに使い方、障害別対処、特典と課金の条件、停止・再開の手順を記載する。シェルとSitesを再ビルドする。Step 1 のテストをChromeとWebKitで成功させ、既存の `test/jigsaw-browser.mjs` と `test/jigsaw-file.mjs` を回帰確認する。
- [x] **Step 4** 通常テスト一式・型検査・lint・通信遮断PC単体版を実行する。APKの署名、画像、Android実機2台の表示、ブラウザへの固定導線を確認する。配布物を照合する。

## 公開時の確認

マージ後の同一の内容をSitesに配布し、旧キャッシュからの更新と公開版の初期絵、未ログインの拒否を確認する。実際の生成と本人アルバムは、特典の対象組織と承認された鍵の設定が確認でき、本人で操作できる場合に1枚で検証する。未確認の項目は完了扱いにしない。
