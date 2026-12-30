# UNO 公開 Web 版除外・手元明示フラグ限定 設計書

## 1. 目的と背景

権利関係により、誰でもアクセスできる公開 Web 版（`npm run build` / `dist/` / `public/offline.html` / `public/sw.js` / 公開 PC 単体版 `outputs/board-game-<ver>.html` / 公開 Android APK `outputs/board-game.apk`・`outputs/board-game-<ver>.apk`）に **UNO** を含めないようにする。
UNO のコード本体はリポジトリ内に保持し、明示フラグ `BANBIYORI_ENABLE_UNO=1` を指定した手元環境（ローカル開発・個人用 PC 単体版 `outputs/board-game-<ver>-uno.html`・個人用 Android APK `outputs/board-game-uno.apk`・`outputs/board-game-<ver>-uno.apk`・UNO 専用テスト）でのみ有効化する。

- 対象チケット: [カード #47](https://scrum-board-ajs5phscdq-an.a.run.app/items/47?project=25)
- 公開サイト（`https://banbiyori.lankylyre128.chatgpt.site`）は現在 1.34.0（ボウリングまで・UNO 未デプロイ）。本対応でも公開サイトへのデプロイは行わない。

## 2. 決めたこと（ユーザー確認済み）

- 採用方針: **公開 Web 版から UNO を完全に除外し、手元限定にする（既定の Web ビルド・API・公開 `offline.html`・公開 `sw.js` には含めず、明示フラグ `BANBIYORI_ENABLE_UNO=1` 時のみ有効化）**。
- 許可環境変数の書式: すべての CLI・Node 実行において `BANBIYORI_ENABLE_UNO === '1'` の厳密一致のみ有効とする。未設定・`'0'`・`'false'`・`'true'`・`' 1 '`・`'1\n'`・`' 1'`・`'1 '` はすべて無効（fail-closed、L-462 / L-752）。
- 公開ビルドの環境変数隔離（L-752）:
  - `node scripts/shell.mjs` 単体実行時は環境変数に関わらず常に `includeUno: false` で公開用 6 ファイルを生成する。
  - `npm run build`（Vite `command === 'build'`）は環境変数 `BANBIYORI_ENABLE_UNO` の値に関わらず常に `enableUno = false`（公開版・fail-closed）固定とする。`scripts/build-verified.sh` でも先頭で `unset BANBIYORI_ENABLE_UNO` を実行し（`'1'` なら非ゼロ終了でも可。本設計では `BANBIYORI_ENABLE_UNO=1` 検知で非ゼロ終了する）、公開ビルド環境への混入を二重に防ぐ。
  - Vite の `command === 'serve'`（ローカル開発サーバー）のみ `process.env.BANBIYORI_ENABLE_UNO === '1'` で有効化を許可する。
- CLI `--include-uno` 引数は設けない（`scripts/standalone.mjs` は未知引数で非ゼロ終了し、フラグは `BANBIYORI_ENABLE_UNO === '1'` のみ。`android/build.ps1` は明示スイッチ `-IncludeUno` を使用）。

- 実装で変えた点: ホームと案内のゲーム数は、ブリッジの固定値ではなく `roomKinds.length` から求める。3つの差し替え先は `lib/uno/bridge-check.ts` で型を照合し、拒否の条件は `lib/uno/exclusion.ts` の1か所に置く。公開ビルドに UNO のモジュールが入るとビルドを失敗させる。

## 3. 対象外

- 公開サイトへのデプロイ。
- 公開クライアントに残る、画面にも機能にも現れない内部の識別子（`openUno` などの関数名）の改名。遊べないことが目的で、ソースは公開リポジトリにある。
- UNO のルール・ゲームロジック・UI デザインの変更（`lib/uno/cards.ts`, `game.ts`, `cpu.ts`, `lesson.ts`, `app/uno/*` 本体の振る舞いは変えない）。
- 既存 DB 内の UNO 記録・部屋行の削除マイグレーション（非表示・API 拒否のみ行い、既存データを暗黙に書き換えない。L-015）。
- ユーザーアカウント別の公開 Web 上での許可制御（別方式のため不採用）。
- サービスワーカーの `uno` プッシュ通知表示（公開 `sw.js` に `'UNO'` 文字列や分岐を持たせないため削除する）。

## 4. アーキテクチャと差し替え境界

esbuild（`scripts/shell.mjs` / `test/speed-browser-tools.mjs`）や Vite 8（Rolldown）は、別モジュールから import した関数 `isUnoEnabled()` の戻り値を呼び出し側で定数畳み込みしない（L-018 / L-023）。そのため、**UNO 固有のコード・CSS・文字列・テーブル・メニュー項目・ヘルプ文言はすべて `.disabled` 差し替え境界（ブリッジモジュール）の有効側ファイル内だけに閉じ込める**。これにより、Vite（RSC/SSR/Client）・esbuild・Node `--experimental-strip-types` の全環境で構造的にゼロ混入を保証する。

### 4.1 機能フラグ（`lib/uno/enabled.ts`）

- ビルド時定数 `declare const __BANBIYORI_ENABLE_UNO__: boolean | undefined` を参照する。
- `export function isUnoEnabled(): boolean`:
  1. `typeof __BANBIYORI_ENABLE_UNO__ === 'boolean'` の場合（Vite / esbuild ビルド済みコード）は `__BANBIYORI_ENABLE_UNO__` をそのまま返す。
  2. それ以外（Node.js `--experimental-strip-types` 直接実行）では `typeof process !== 'undefined' && process.env?.BANBIYORI_ENABLE_UNO === '1'` を返す。
- ブラウザで `typeof __BANBIYORI_ENABLE_UNO__ === 'undefined'` の場合は `false`（fail-closed）。

### 4.2 3 つのビルド時差し替え境界（＋共通除外モジュール）

すべての UNO 依存コード・文字列・CSS・テーブルは以下の 3 ブリッジに集約する。

| 境界 | 有効版（`BANBIYORI_ENABLE_UNO=1`） | 無効版（既定・公開ビルド） |
| --- | --- | --- |
| UI<br>`app/uno/uiBridge.tsx` | `import './uno.css'`、`UnoCard`, `UnoArt`, `renderUnoArt(kind: RoomKind): ReactNode`, `Uno`, `export { Online as UnoOnline } from './Online'`, `UnoFields`, `UnoPast`, `renderUnoPast(record: UnoResult, key: string): ReactNode`, `UnoHelpSection`, `UnoSoloEntry`, `UnoTutorialCourse`, `UnoFriendFields`, `UnoPanelView`, `isUnoPanelName(panel): panel is UnoPanel`, `unoEnabled: true`, `unoGameCount: 16`, `unoVsCount: 15`, `unoResultsGridClass: 'grid-16'`, `unoRecordHelpSuffix`, `unoRecordNote`, `unoFriendExitPrompt`, `unoResultLabel: 'UNO'`（すべて UNO 文言・パネル名・CSS を有効版のみに閉じ込める） | `app/uno/uiBridge.disabled.tsx`: 全コンポーネントと `renderUnoArt` / `renderUnoPast` は `() => null`、`isUnoPanelName = () => false`、`unoEnabled = false`、文字列は `''`、`unoGameCount = 15`、`unoVsCount = 14`、`unoResultsGridClass = ''`。`app/uno/*`・`uno.css`・`'uno'`/`'UNO'` 実行時リテラルを一切含まない（型注釈は除く。検査対象はビルド済み成果物と実行時コード） |
| クライアント成績・補助<br>`lib/uno/clientBridge.ts` | `unoPrefix`, `saveUno`, `readUno`, `unoSummary`（`./records.ts`/`./result.ts` から `isUnoEnabled()` ガード付きで委譲）、`unoRoomTitles: { uno: 'UNO' }`、`unoEnabledFlag: true`、`unoRequestFlag: { un: 1 }`、`unoGuestKeyPattern: 'uno|'`、`unoFriendInviteMap: { 'un-friend': 'uno' }`、`unoCreateFields(options)`（`{ kind: 'uno', ...options }`）、`unoPanelKey(kind: 'menu'|'cpu'|'learn'|'friend'): UnoPanelKey | null`、`isUnoPanelKey(panel)`、`isUnoGameKind(kind)`、`unoScopeKind: RoomKind | null`、`unoRoomIsUno<T>(room: T): room is Extract<NonNullable<T>, { un: 1 }>`、`unoPollResolved`（旧 `isUnconfirmedUnoResolved` 本体をここへ移動して循環参照を解消）、`unoPollInterval(snapshot)`（`unoRoomIsUno(snapshot)` ガード後に `turn===seat?2400:950`） | `lib/uno/clientBridge.disabled.ts`: `unoPrefix = ''`, `saveUno = () => false`, `readUno = () => []`, `unoSummary = () => ({wins:0,losses:0,draws:0,played:0,rate:null})`, `unoRoomTitles = {}`, `unoEnabledFlag = false`, `unoRequestFlag = {}`, `unoGuestKeyPattern = ''`, `unoFriendInviteMap = {}`, `unoCreateFields = () => null`, `unoPanelKey = () => null`, `isUnoPanelKey = () => false`, `isUnoGameKind = () => false`, `unoScopeKind = null`, `unoRoomIsUno = () => false`, `unoPollResolved = () => false`, `unoPollInterval = () => null`。`'uno'`/`'UNO'`/`'un'`/`'banbiyori-uno'` 実行時リテラルを一切含まない |
| サーバー API / 検証<br>`lib/uno/serverBridge.ts` | `isUnoEnabled()` ガード付きで `createUno`, `joinUno`, `unoRequest`（`Promise<Response>`）, `unoSnapshot`, `isUnoRecordKey`, `validUnoRecordEntry`, `isUnoState(state): state is UnoRoom`（`'un' in state \|\| state?.game?.kind === 'uno'`）, `isUnoKind(kind)`（`kind === 'uno'`）, `isUnoSeatKind(kind)`（`kind === 'uno'`）, `unoOngoingFilter()`（`''`）, `unoHasCreateVersion(cmd)`（`cmd.un === 1`）, `unoHasRoomVersion(cmd)`（`cmd.un === 1`）を委譲 | `lib/uno/serverBridge.disabled.ts`: `createUno = () => null`, `joinUno = () => undefined`, `unoRequest = async () => failure('missing', 404)`（`lib/roomHttp.ts` の JSON＋`Cache-Control: no-store`）, `unoSnapshot = () => null`, `isUnoRecordKey = () => false`, `validUnoRecordEntry = () => false`, `isUnoState = (s): s is UnoRoom => ...`（※ 判定の `'un'`/`'uno'` リテラルがサーバー除外の必須要素となるため、後述 §4.2.1 のとおり最小限の拒否条件のみ保持） |

#### 4.2.1 サーバー側 DB 除外条件の扱い（L-018 / L-023）

既存 DB に残った UNO 部屋行や API 要求 `kind: 'uno'` を確実に拒否・除外するには、サーバー側（`dist/server/` のみ）で以下を判定する必要がある:
- `lib/uno/serverBridge.disabled.ts`:
  - `isUnoKind(kind)` は `kind === 'uno'`（`create`/`invite` の 400 `invalid` 拒否に必須）
  - `isUnoState(state)` は `!!state && typeof state === 'object' && ('un' in state || (state as {game?:{kind?:unknown}}).game?.kind === 'uno')`（`answerInvitation` の 404 `inviteGone` と 6 桁コード経路の 404 `missing` に必須）
  - `isUnoSeatKind(kind)` は `kind === 'uno'`（`banbiyori-seat-v1` の拒否に必須）
  - `unoOngoingFilter()` は `" AND COALESCE(json_extract(state,'$.game.kind'),'')<>'uno' AND json_extract(state,'$.un') IS NULL"`（`lib/friends/active.ts` で既存 UNO 行が他ゲームの招待・再戦・`contacts()` を塞がないために必須）
- これら最小限の拒否・除外述語には、ゲームルール・カード定義・UI・CSS・日本語文言・`'banbiyori-uno-v1-'` 接頭辞・`'uno-table'` 等は一切含まれない。**クライアント配布物（`dist/client/`, `public/offline.html`, `public/sw.js`, `outputs/board-game-<ver>.html`, `outputs/board-game-<ver>.apk` の `assets/`）には 1 バイトも入らない**。

#### 4.2.2 差し替え解決ルール（Vite・esbuild 共通）

- `app/globals.css` から `@import "./uno/uno.css";` を削除し、`app/uno/uiBridge.tsx` 内でのみ読み込む。
- 単純な文字列エイリアスではなく、`importer` から解決した絶対パス（`source` の `?`・`#` クエリ/ハッシュを除去し、`path.resolve`・`replaceAll('\\', '/')`・拡張子 `.ts`/`.tsx` 除去で正規化）が以下 3 つのいずれかに一致した場合に、対応する `.disabled` ファイルへ差し替える:
  1. `<root>/app/uno/uiBridge` → `<root>/app/uno/uiBridge.disabled.tsx`
  2. `<root>/lib/uno/clientBridge` → `<root>/lib/uno/clientBridge.disabled.ts`
  3. `<root>/lib/uno/serverBridge` → `<root>/lib/uno/serverBridge.disabled.ts`
- `!importer` または `\0` で始まる仮想モジュール ID は早期 return し、`@/` エイリアスが使われた場合も `<root>/` へ正規化して照合する。
- これにより `app/Results.tsx` の `../lib/uno/clientBridge`、`lib/rooms.ts` の `./uno/serverBridge.ts`、`lib/roomResume.ts` の `./uno/clientBridge.ts`、`lib/player/records.ts` の `../uno/serverBridge.ts`、`app/*` の `./uno/uiBridge` すべてを漏れなく差し替える。
- Node `--experimental-strip-types` 実行時は差し替えプラグインが動かないため、有効版ブリッジ（`clientBridge.ts`・`serverBridge.ts`）内の各関数も `isUnoEnabled()` ガードを持ち、同一の拒否結果を返す（二重防御）。
- **型定義**: 既存ファイルが UNO 型を `import type` で参照する箇所はコンパイル後に消えるため維持し、`tsc --noEmit` が 0 errors であることを保証する。

### 4.3 ビルド・配布スクリプト契約

1. **`vite.config.ts`**:
   - `const enableUno = command === 'serve' && process.env.BANBIYORI_ENABLE_UNO === '1'`（`command === 'build'` は常に `false` 固定・fail-closed）。
   - `define: { __BANBIYORI_ENABLE_UNO__: JSON.stringify(enableUno) }`
   - `!enableUno` 時は `enforce: 'pre'` のカスタム Vite プラグイン（`resolveId(source, importer)` で §4.2.2 の正規化絶対パス照合）を登録し、`rsc`・`ssr`・`client` 全環境で 3 ブリッジを差し替える。
2. **`scripts/build-verified.sh`**:
   - `BANBIYORI_ENABLE_UNO` が `'1'` ならエラー終了（公開ビルドへの残留防止。L-752）。それ以外の値でも `unset BANBIYORI_ENABLE_UNO` してからビルドを実行する。
3. **`scripts/shell.mjs`**:
   - `export async function buildShell({ includeUno = false, writePublic = true, privateOut = undefined } = {})` を提供する。
   - 戻り値は `{ html: string, bundleId: string, cache: string | null }`（`html` は `data-bundle` 付与済み、`writePublic: false` 時は `cache: null`）。
   - `writePublic: false` 時は `public/cpu-v1.js`・`public/review-v1.js`・`public/hint-v1.js`・`public/offline.html`・`public/licenses.txt`・`public/sw.js` の **6 ファイルすべてを一切生成・更新しない**（ワーカー 3 本は `write: false` 相当、または既存の公開ワーカーを使用）。
   - esbuild `define` に `'__BANBIYORI_ENABLE_UNO__': JSON.stringify(Boolean(includeUno))` を設定し、`!includeUno` 時は `onResolve` プラグインで §4.2.2 の正規化絶対パス照合により 3 ブリッジを差し替える。
   - `process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href` で CLI 実行をガードする（import 時は副作用なし）。
   - CLI 通常実行（`node scripts/shell.mjs`）は環境変数を参照せず**常に `includeUno: false, writePublic: true`** で公開用 6 ファイルを生成する（L-752）。
   - CLI `--private-out <path>` 指定時は `process.env.BANBIYORI_ENABLE_UNO === '1'` を必須とし（未設定・`'0'`・`'1\n'`・`' 1 '` 等はすべて非ゼロ終了）、`path.relative(path.resolve('public'), path.resolve(privateOut))` で `public/` 配下および `public` 自身への出力を拒否してから、`buildShell({ includeUno: true, writePublic: false, privateOut })` で `<path>` のみに UNO 入り HTML を書き出す。
4. **`scripts/service-worker.js`**:
   - `games` マップから `uno:'UNO'` を削除し、公開用 `public/sw.js` に UNO の痕跡を残さない。
5. **`scripts/standalone.mjs`**:
   - `export function standaloneFile(manifest, includeUno = false)` は `false` で `outputs/board-game-<ver>.html`、`true` で `outputs/board-game-<ver>-uno.html` を返す。
   - 未知の CLI 引数（旧案 `--include-uno` を含む）が渡された場合は非ゼロ終了する。
   - 有効判定は `process.env.BANBIYORI_ENABLE_UNO === '1'` のみ。
   - 無効時: `public/offline.html` を読み込み、梱包前に §5.1 クライアント禁止マーカー検査（生テキスト＋`\uXXXX` デコード）を通して一致したら非ゼロ終了し、通過時のみ `outputs/board-game-<ver>.html` を生成する。
   - 有効時: `buildShell({ includeUno: true, writePublic: false })` の戻り値 `html` を使って `outputs/board-game-<ver>-uno.html` を生成する（`public/` は不変更）。
6. **`android/build.ps1`**:
   - `[switch]$IncludeUno` パラメーターを追加する。
   - 既定: `public\offline.html` を梱包前に §5.1 クライアント禁止マーカー検査（Node 経由で `scripts/check-public-uno.mjs` を呼ぶか `test/uno-gate.mjs` と共通化した検証ヘルパーを実行）して、通過時のみ `$stage\assets\offline.html` へコピーし `outputs\board-game.apk` を出力する。
   - `-IncludeUno`: `public\offline.html` を `$stage\assets` へ**コピーせず**、`$env:BANBIYORI_ENABLE_UNO = '1'` を一時設定して `node scripts/shell.mjs --private-out "$stage\assets\offline.html"` を実行し（`try/finally` で元の環境変数を復元）、`outputs\board-game-uno.apk` を出力する（`public\offline.html` は不変更）。
   - バージョン付きファイル（`outputs/board-game-1-35-0.apk` / `outputs/board-game-1-35-0-uno.apk`）への複製は検証手順で `Copy-Item` する。

## 5. 各層の防御・除外要件（L-018 / L-023 / L-8062 / L-015）

| 層 / ファイル | 無効時（既定・公開ビルド）の契約 | 有効時（`BANBIYORI_ENABLE_UNO=1`） |
| --- | --- | --- |
| `lib/roomKinds.ts` | `publicRoomTitles`（14 対戦ゲーム）を基準とし、`clientBridge` の `unoRoomTitles` をスプレッドする: `export const roomTitles: Partial<Record<RoomKind, string>> = {...publicRoomTitles, ...unoRoomTitles}`、`export const roomKinds = Object.keys(roomTitles) as RoomKind[]`、`export type RoomKind = keyof typeof publicRoomTitles \| 'uno'`。未要求の別名関数は追加しない。 | `'uno': 'UNO'` を含む 15 対戦ゲーム |
| `lib/rooms.ts` | `serverBridge` 経由。`create` / `invite` で `isUnoKind(cmd.kind)` かつ `!isUnoEnabled()` なら 400 `invalid`（DB 書込・プッシュ通知 0 回）。`answerInvitation` では `hasValidRoomVersion(state, cmd)` および当事者チェックより**前**に `if (isUnoState(state) && !isUnoEnabled()) return failure('inviteGone', 404)` を判定。6 桁コード経路でも `if (isUnoState(state) && !isUnoEnabled()) return failure('missing', 404)` を判定（`read`/`join`/`move`/`resign`/`next`/`tick`/`cancel` 全 7 op）。`snapshot` は `unoSnapshot` が `null` なら `failure('missing', 404)` 相当で HTTP 200 `null` を返さない（構造上 `!isUnoEnabled()` で `snapshot` 前に 404 返却）。`hasValidCreateVersion` / `hasValidRoomVersion` は `serverBridge` 経由。 | 既存どおり UNO 部屋を処理 |
| `lib/friends/active.ts` | 旧 `ongoing`/`available` 定数を削除し、`ongoingSql()` と `availableSql()` に置換（`tsc --noEmit` で全 6 呼び出し元の漏れを防ぐ）。`!isUnoEnabled()` 時は `unoOngoingFilter()`（`AND COALESCE(json_extract(state,'$.game.kind'),'')<>'uno' AND json_extract(state,'$.un') IS NULL`）を付与。呼び出し元: `lib/rooms.ts`, `lib/roomTable.ts`, `lib/speed/room.ts`, `lib/tag/invites.ts`, `lib/tag/room.ts`, `lib/friends/store.ts`。 | 既存どおり全ゲームを対象 |
| `lib/friends/store.ts` | `ongoingSql()` に統一し、重複した JS 側 `'uno'` フィルタは置かない（DB 行自体は消さない。L-015）。`contacts()` が `ORDER BY r.expires DESC` の先頭行を選ぶため、`ongoingSql()` が有効な非 UNO 招待を隠さない。 | 既存どおり招待を表示 |
| `lib/player/records.ts` | `serverBridge` 経由。`if (isUnoRecordKey(key)) return validUnoRecordEntry(item)`（無効時は `false`）。`banbiyori-seat-v1` の許可種別も `if (!isUnoEnabled() && isUnoSeatKind(data?.game?.kind)) return false` を追加。 | 既存どおり検証 |
| `lib/player/guestCleanup.ts` | `clientBridge` の `unoGuestKeyPattern` を正規表現に埋め込む（無効時は `''`）。別ゲームのゲストキー掃除は継続。 | `'uno\|'` を含み従来どおり掃除 |
| `lib/roomResume.ts` | `clientBridge` 経由。`!unoEnabledFlag` 時は `loadRoom()` / `roomSummary()` が `kind === 'uno'` を復帰対象外にし、**`clearRoom()` は呼ばず保存済み `banbiyori-seat-v1` を残す**（L-015）。`rememberRoom()`（`unoRoomIsUno(room)` 時）・`keepUnoSeat()`・`rejectUnoRematch()`・`unoVotePending()` は no-op / `false`。 | 既存どおり動作 |
| `app/roomClient.ts` | `clientBridge` の `unoRequestFlag` を本文へ展開（無効時は `{}`、有効時は `{ un: 1 }`）。 | `un: 1` を付与 |
| `app/roomPoll.ts` | `clientBridge` 経由（`unoPollResolved` / `unoPollInterval` / `unoRoomIsUno`）。無効時は `'un'` 分岐・`isUnconfirmedUnoResolved` を公開クライアントに含めない。 | 既存どおり動作 |
| `app/useTable.ts` | `clientBridge`（`unoEnabledFlag`, `unoRoomIsUno`, `unoPollResolved`, `unoPanelKey`, `unoCreateFields`, `isUnoGameKind`）で `createUno` / `submitUno` / `unconfirmedUno` / `agreeNext` / `verifyUno` 分岐をガードし、公開関数 `openUno` / `openUnoCpu` / `openUnoLearn` は `const key = unoPanelKey(...); if (!key) return; show(key)` で無効時は遷移自体を起こさない（`show` 自体のシグネチャは変えず、非 UNO 側では `unoPanelKey` が常に `null` のため `uno*` / `un-friend` を生成・描画しない）。 | 既存どおり動作 |
| `app/friendPanel.ts` | `clientBridge` の `unoFriendInviteMap` を展開（無効時は `{}`、`'un-friend'` なし）。 | `'un-friend': 'uno'` を含む |
| `app/Share.tsx` | `roomTitles[live.game.kind] ?? ''` と `unoRoomIsUno(live)` を使い、`'un' in live` の直書きを除去。 | 既存どおり動作 |
| `app/FriendWaiting.tsx` | `roomTitles[game.kind] ?? ''` を使う。 | 既存どおり動作 |
| `app/BoardApp.tsx`, `app/Pieces.tsx`, `app/Solo.tsx`, `app/Tutorial.tsx`, `app/FriendControls.tsx`, `app/Friends.tsx`, `app/Results.tsx` | すべて `uiBridge` / `clientBridge` 経由で描画・文言・分岐を取得。無効時はホーム 15 ゲーム、対戦 14 種目、`Results` 15 ボタン（`all`＋14 種目）、`BoardApp.tsx` のフレンド確認文言にも `'UNO'` を残さない。 | 既存どおり 16 ゲーム（対戦 15 種目）・`Results` 16 ボタン（`.grid-16`） |
| `app/Guide.tsx` | `uiBridge` の `unoGameCount`（「全15ゲーム」／「全16ゲーム」）と `UnoHelpSection` を使用。 | 同左 |
| `app/Player.tsx` | `uiBridge` の `unoVsCount`（「14種類の対戦ゲーム」／「15種類の対戦ゲーム」）と `unoRecordHelpSuffix` を使用。 | 同左 |
| `app/results.css` / `app/uno/uno.css` | `app/results.css` を UNO 導入前の 15 ボタン既定値へ戻す: `.record-view .result-games{grid-template-columns:minmax(0,.76fr) repeat(7,minmax(0,1fr))}`、`.record-view .result-games .result-game.all{grid-row:span 2;grid-template-rows:1fr auto}`、`.record-view .result-game.all .all-icon{height:100%}`、`@media(max-width:574px)` 内の `.record-view .result-games .all-icon{height:100%}`、`@media(max-width:365px)` 内の `.result-games{grid-template-columns:repeat(3,minmax(0,1fr))}`（`.record-view .result-games` 併記を外す）。16 ボタン配置（`repeat(8,minmax(0,1fr))`・`grid-row:auto`・`height:52px`/`37px`・`≤365px` の `repeat(4,minmax(0,1fr))`）は `.record-view.grid-16` 配下へ定義。`.result-game.uno`・`.record-view.uno`・`.past-game.uno` は `app/uno/uno.css` へ移動（`app/results.css` から `uno` 文字列を除去）。 | `Results.tsx` が `unoResultsGridClass`（`'grid-16'`）を付与 |
| `README.md` | 公開版は全 15 ゲーム（対戦 14 種目）である旨を明記し、UNO は権利関係のため既定無効・手元フラグ `BANBIYORI_ENABLE_UNO=1` 限定であることを手順付きで記載。 | - |

### 5.1 文字列・混入ゼロ検査の定義（共通ヘルパー `scripts/check-public-uno.mjs`）

公開クライアント配布物（`public/offline.html`, `public/sw.js`, `dist/client/` 全 `.js`・`.css`・`.html`, `outputs/board-game-1-35-0.html`, `outputs/board-game-1-35-0.apk` 内 `assets/` の全 `.js`・`.css`・`.html`）に対し、**生テキスト**と **`\uXXXX` デコード後テキスト**の両方で以下の禁止パターンが 0 件であること:
- `banbiyori-uno-v1-`
- `uno-table` / `uno-card-btn` / `uno-dialog` / `uno-summary` / `uno-options` / `uno-curtain` / `uno-catch` / `uno-call`
- `un-friend` / `uno-cpu` / `uno-learn`
- `.result-game.uno` / `.record-view.uno` / `.past-game.uno`
- `ワイルドドロー4` / `UNO忘れ` / `UNOの遊び方` / `フレンド一覧を開くとUNOを終了します` / `UNOはCPU戦と` / `UNO宣言`
- `全16ゲーム` / `15種類の対戦ゲーム`
- `/["']?uno["']?\s*:\s*["']UNO["']/`
- `/["']?kind["']?\s*:\s*["']uno["']/`
- `isUnconfirmedUnoResolved`

公開サーバー配布物（`dist/server/` 全 `.js`・`.mjs`）に対しても、上記のうち §4.2.1 の拒否・除外述語（`kind === 'uno'`, `'un' in state`, `<>'uno'`）以外のすべてが 0 件であること（`banbiyori-uno-v1-`, `uno-table` 等, 日本語 UNO 文言, `uno:'UNO'`, `kind:'uno'` が 0 件）。

## 6. テスト・検証計画（L-187）

1. **新規 `test/uno-gate.mjs`（Node 単体・ビルド成果物検査）**:
   - 無効（未設定・`'0'`・`'false'`・`'true'`・`' 1 '`・`'1\n'`・`' 1'`・`'1 '`）時に `isUnoEnabled() === false` であること。
   - `BANBIYORI_ENABLE_UNO=1` の子プロセスで `isUnoEnabled() === true`、`roomKinds` 15 件（`'uno': 'UNO'` あり）、`guestRecordKey('banbiyori-uno-v1-' + idA) === true`、`friendPanel` に `'un-friend'` あり、`unoRequestFlag` に `un: 1` あり。
   - 無効時の各補助モジュール確認（子プロセス含む）:
     - `lib/roomKinds.ts`: 14 件で `'uno'` なし。
     - `lib/player/guestCleanup.ts`: `banbiyori-uno-v1-*` は `false`、`banbiyori-result-v1-*` 等は `true`。
     - `lib/roomResume.ts`: `loadRoom()` / `roomSummary()` が `kind: 'uno'` を無視し、**かつ保存済み `banbiyori-seat-v1` を削除しない**こと、`rememberRoom` / `keepUnoSeat` / `rejectUnoRematch` / `unoVotePending` が `false` であること。
     - `app/friendPanel.ts`: `'un-friend'` が対象外。
     - `lib/uno/serverBridge.disabled.ts` 単体: `unoRequest` が HTTP 404・JSON `{ error: 'missing', ... }`・`Cache-Control: no-store`、`unoSnapshot` が `null`、`createUno` が `null`、`isUnoRecordKey` / `validUnoRecordEntry` が `false`。
   - 無効時の API 奥層テスト（L-8062 / L-187）:
     - `roomApi`: `create` / `invite`（`kind: 'uno'`、`un: 1` あり・なし両方）が 400 `invalid`（DB 行 0 件・通知 0 回）。
     - `answerInvitation` 全 4 op（`acceptInvite`/`openInvite`/`cancelInvite`/`declineInvite`）: 既存 DB の `'un' in state` 行に対し、`un: 1` なし（`409 update` より前）および非当事者＋`un: 1`（`403 denied` より前）の両方で 404 `inviteGone`。
     - 6 桁コード全 7 op（`read`/`join`/`move`/`resign`/`next`/`tick`/`cancel`）: 既存 DB の `'un' in state` 行に対し、有効 `code`/`table`/`version`・`un: 1` 有無・参加者/非参加者すべてで 404 `missing`。
     - `lib/friends/active.ts`・`friendsApi` `{ op: 'list' }`: 同一フレンド関係に **期限の新しい未終了 UNO 招待行** と **期限の古い有効な `chess` 招待行** の 2 行を置き、`{ op: 'list' }` が `chess` 招待を返し UNO 行を返さないこと（かつ DB の UNO 行は残ること）、さらに未終了 UNO 行があっても別ゲームの新規招待・再戦が成功すること。
     - `validEntry`: `revision: 0` かつ 9 キー完全有効形式の `banbiyori-uno-v1-*` と、有効形式の `banbiyori-seat-v1`（`game.kind: 'uno'`）の両方を `false` で拒否すること。
   - `scripts/shell.mjs --private-out` が `BANBIYORI_ENABLE_UNO` 未設定・`'0'`・`'1\n'`・`' 1 '` 時と `public/` 配下指定時に非ゼロ終了し、`public/offline.html` を書き換えないこと。
   - `scripts/standalone.mjs` が未知引数（`--include-uno` 等）で非ゼロ終了し、無効時に `public/offline.html` が禁止マーカーを含むと非ゼロ終了すること。
   - `BANBIYORI_ENABLE_UNO=1` 環境で `vite.config.ts` の `command === 'build'`（`npm run build`）を実行しても `dist/` に §5.1 禁止マーカーが含まれないこと（`scripts/build-verified.sh` は `BANBIYORI_ENABLE_UNO=1` で拒否）。
   - 公開ビルド成果物（`public/offline.html`, `public/sw.js`, `dist/client/`, `dist/server/`, `outputs/board-game-1-35-0.html`, `outputs/board-game-1-35-0.apk` 内 `assets/`）の §5.1 検査通過。
   - 個人用ビルド成果物（`outputs/board-game-1-35-0-uno.html`, `outputs/board-game-1-35-0-uno.apk` 内 `assets/offline.html`）に `UNO` / `uno-table` / `banbiyori-uno-v1-` が含まれること。
2. **既存テスト更新**:
   - `test/lobby-games.mjs`, `test/hockey-results.mjs`, `test/memory-online-browser.mjs`, `test/speed-online-browser.mjs`, `test/speed-release-browser.mjs`, `test/tag-browser.mjs`, `test/push-worker.mjs`: 公開 15 ゲーム（対戦 14 種目）を既定として確認。
   - `test/push.mjs`: 無効時は UNO を除いた `roomKinds`（14 種目）で全件通過し `kind: 'uno'` の招待は 400 `invalid`・通知 0 回。有効時（`BANBIYORI_ENABLE_UNO=1`）は UNO を含む 15 種目で招待・通知まで通過すること。
   - `test/speed-browser-tools.mjs`: `fixture({ includeUno = false } = {})` とし、esbuild に `__BANBIYORI_ENABLE_UNO__` と `!includeUno` 時の §4.2.2 差し替えプラグインを適用する。
   - `test/uno-cards.mjs`, `test/uno-game.mjs`, `test/uno-cpu.mjs`, `test/uno-records.mjs`, `test/uno-rooms.mjs`, `test/uno-srp.mjs`, `test/uno-browser.mjs`, `test/uno-online-browser.mjs`: `BANBIYORI_ENABLE_UNO=1` で全件検証し、ブラウザテストは `fixture({ includeUno: true })` を渡す。
   - `test/uno-release.mjs`: 公開用 `public/offline.html`・`public/sw.js` に §5.1 の禁止マーカーが 0 件であることを確認するテストへ更新する。
   - `test/uno-release-browser.mjs`: 公開単体版 `outputs/board-game-1-35-0.html` が 15 ゲーム・UNO なしであること、および個人用 `outputs/board-game-1-35-0-uno.html` が 16 ゲーム・チュートリアル・CPU 動作可能であることを WebKit で検証する。
3. **配布物生成・整合・既存回帰（実行順序固定）**:
   1. `npx tsc --noEmit`（0 errors）
   2. `npm run lint`（0 errors、warning ≤ 465）
   3. `node scripts/shell.mjs`（公開 `public/offline.html` / `public/sw.js` 生成・SHA-256 記録）
   4. `node scripts/standalone.mjs`（公開 `outputs/board-game-1-35-0.html` 生成）
   5. `pwsh -NoProfile -File android/build.ps1` → `Copy-Item outputs/board-game.apk outputs/board-game-1-35-0.apk -Force`（公開 APK・`public/offline.html` と SHA-256 一致）
   6. `BANBIYORI_ENABLE_UNO=1` で `node scripts/standalone.mjs`（個人用 `outputs/board-game-1-35-0-uno.html` 生成）
   7. `pwsh -NoProfile -File android/build.ps1 -IncludeUno` → `Copy-Item outputs/board-game-uno.apk outputs/board-game-1-35-0-uno.apk -Force`（個人用 APK）
   8. 手順 6・7 後も `public/offline.html` / `public/sw.js` の SHA-256 が手順 3 と一致することを確認。
   9. `npm run build`（既定の公開ビルド）
   10. `node --experimental-strip-types --test test/uno-gate.mjs test/uno-release.mjs test/memory-release.mjs test/lobby-games.mjs test/push.mjs test/push-worker.mjs test/guest-records.mjs`（無効時）
   11. `BANBIYORI_ENABLE_UNO=1` で `node --experimental-strip-types --test test/uno-cards.mjs test/uno-game.mjs test/uno-cpu.mjs test/uno-records.mjs test/uno-rooms.mjs test/uno-srp.mjs test/push.mjs`（有効時）
   12. ブラウザテスト（WebKit）: `uno-release-browser.mjs`、`BANBIYORI_ENABLE_UNO=1` で `uno-browser.mjs` / `uno-online-browser.mjs`、回帰 `hockey-results.mjs` / `memory-online-browser.mjs` / `speed-online-browser.mjs` / `speed-release-browser.mjs` / `tag-browser.mjs`。
