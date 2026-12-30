# UNO 公開 Web 版除外・手元明示フラグ限定 実装計画

- 設計書: [docs/superpowers/specs/2026-12-31-uno-private-gate.md](../specs/2026-12-31-uno-private-gate.md)
- 対象チケット: [カード #47](https://scrum-board-ajs5phscdq-an.a.run.app/items/47?project=25)
- 参照知見: `L-462`, `L-752`, `L-018`, `L-023`, `L-8062`, `L-015`, `L-187`

## 段階 1: コアフラグ・差し替えブリッジ・サーバー/DB/永続層

### 1.1 新規ファイル作成
- **`lib/uno/enabled.ts`**:
  - `declare const __BANBIYORI_ENABLE_UNO__: boolean | undefined`
  - `export function isUnoEnabled(): boolean`（`typeof __BANBIYORI_ENABLE_UNO__ === 'boolean'` なら定数返却、それ以外は `typeof process !== 'undefined' && process.env?.BANBIYORI_ENABLE_UNO === '1'`）
- **`lib/uno/serverBridge.ts`** / **`lib/uno/serverBridge.disabled.ts`**:
  - 共通契約エクスポート:
    - `createUno(cmd, id, profile, invited)`（無効時 `null`）
    - `joinUno(state, id, profile, now)`（無効時 `undefined`）
    - `unoRequest(db, row, state, cmd, id, profile, now): Promise<Response>`（無効時 `async () => failure('missing', 404)`）
    - `unoSnapshot(row, state, id)`（無効時 `null`）
    - `isUnoRecordKey(key: string): boolean`（無効時 `false`）
    - `validUnoRecordEntry(item: Entry): boolean`（無効時 `false`）
    - `isUnoKind(kind: unknown): boolean`（両版とも `kind === 'uno'`）
    - `isUnoSeatKind(kind: unknown): boolean`（両版とも `kind === 'uno'`）
    - `isUnoState(state: unknown): state is UnoRoom`（両版とも `!!state && typeof state === 'object' && ('un' in state || (state as {game?:{kind?:unknown}}).game?.kind === 'uno')`）
    - `unoOngoingFilter(): string`（有効かつ `isUnoEnabled()` なら `''`、無効なら `" AND COALESCE(json_extract(state,'$.game.kind'),'')<>'uno' AND json_extract(state,'$.un') IS NULL"`）
    - `unoHasCreateVersion(cmd): boolean`（有効時 `isUnoEnabled() && cmd.un === 1`、無効時 `false`）
    - `unoHasRoomVersion(cmd): boolean`（有効時 `isUnoEnabled() && cmd.un === 1`、無効時 `false`）
  - `serverBridge.ts` 内の全実行関数も `isUnoEnabled()` でガードし、Node 直接実行（差し替えなし）でも無効時は `serverBridge.disabled.ts` と完全同一に拒否する。
  - `serverBridge.disabled.ts` は `./room.ts` / `./result.ts` を一切 import しない（`../roomHttp.ts` と `../player/identity.ts` の `import type` のみ参照）。
- **`lib/uno/clientBridge.ts`** / **`lib/uno/clientBridge.disabled.ts`**:
  - 共通契約エクスポート（設計書 §4.2 と完全一致）:
    - `export type UnconfirmedUno = { version: number; table: string; round: number; ply: number }`
    - `unoPrefix: string`（有効時 `'banbiyori-uno-v1-'` / 無効時 `''`）
    - `unoEnabledFlag: boolean`（有効時 `isUnoEnabled()` / 無効時 `false`）
    - `unoRequestFlag: Record<string, 1>`（有効かつ `isUnoEnabled()` 時 `{ un: 1 }` / 無効時 `{}`）
    - `unoGuestKeyPattern: string`（有効かつ `isUnoEnabled()` 時 `'uno|'` / 無効時 `''`）
    - `unoRoomTitles: Partial<Record<'uno', string>>`（有効かつ `isUnoEnabled()` 時 `{ uno: 'UNO' }` / 無効時 `{}`）
    - `unoFriendInviteMap: Record<string, 'uno'>`（有効かつ `isUnoEnabled()` 時 `{ 'un-friend': 'uno' }` / 無効時 `{}`）
    - `export type UnoPanelKey = 'uno' | 'uno-cpu' | 'uno-learn' | 'un-friend'`（`lib/` から `app/` への逆依存を避けるためここに定義）
    - `unoCreateFields(options: UnoOptions): Record<string, unknown> | null`（有効かつ `isUnoEnabled()` 時 `{ kind: 'uno', ...options }` / 無効時 `null`）
    - `unoPanelKey(kind: 'menu'|'cpu'|'learn'|'friend'): UnoPanelKey | null`（有効かつ `isUnoEnabled()` 時 `'uno'|'uno-cpu'|'uno-learn'|'un-friend'` / 無効時 `null`）
    - `isUnoPanelKey(panel: unknown): boolean`（有効かつ `isUnoEnabled()` 時 `panel === 'uno' || panel === 'uno-cpu' || panel === 'uno-learn' || panel === 'un-friend'` / 無効時 `false`）
    - `isUnoGameKind(kind: unknown): boolean`（有効かつ `isUnoEnabled()` 時 `kind === 'uno'` / 無効時 `false`）
    - `unoScopeKind: RoomKind | null`（有効かつ `isUnoEnabled()` 時 `'uno'` / 無効時 `null`）
    - `saveUno(result: UnoResult): boolean`
    - `readUno(mode?: Mode): UnoResult[]`
    - `unoSummary(rows: UnoResult[], level?: Level): Summary`
    - `unoRoomIsUno<T>(room: T): room is Extract<NonNullable<T>, { un: 1 }>`（有効かつ `isUnoEnabled()` 時 `!!room && typeof room === 'object' && 'un' in room` / 無効時常に `false`）
    - `unoPollResolved(u: UnconfirmedUno | null, next: { table?: string; version?: number; round?: number; view?: unknown }, locked: boolean): boolean`（旧 `app/roomPoll.ts` の `isUnconfirmedUnoResolved` 本体をここへ移動して循環参照を解消。`isUnoEnabled() && unoRoomIsUno(next)` を確認する）
    - `unoPollInterval(snapshot: { view?: { turn?: number }; seat?: number }): number | null`（有効かつ `isUnoEnabled() && unoRoomIsUno(snapshot)` 時 `snapshot.view?.turn === snapshot.seat ? 2400 : 950` / 無効時 `null`）
  - `clientBridge.disabled.ts` は `lib/uno/*` を一切 import せず、実行時コードに `'uno'` / `'UNO'` / `'un'` / `'banbiyori-uno'` リテラルを一切含まない（型注釈はビルド後に消える）。
- **`scripts/check-public-uno.mjs`**:
  - 設計書 §5.1 のクライアント用・サーバー用禁止パターン配列を定義し、生テキストと `\uXXXX` デコード後テキストの両方を検査する `findPublicUnoLeaks(text, { server = false })`、`assertNoPublicUnoLeaksInText(text, label, opts)`、`assertNoPublicUnoLeaksInPath(targetPath, opts)`（ファイル／ディレクトリ対応、`.js`, `.mjs`, `.css`, `.html` 対象）を明確に分けて export。
  - CLI 実行時は引数で受け取ったパスを検査し、1 件でも検出したら詳細を表示して終了コード 1。
- **`scripts/uno-alias.mjs`**:
  - リポジトリルート（`fileURLToPath(new URL('..', import.meta.url))`）を基準にし、`resolveDisabledUnoBridge(source, importer, rootDir = defaultRootDir)` を export。
  - `!importer` または `source`/`importer` が `\0` で始まる場合は `null`。`source` と `importer` 両方の `?`・`#` 以降を除去し、`@/` は `<rootDir>/` へ変換、`path.resolve`・`replaceAll('\\', '/')`・末尾 `.ts`/`.tsx` 除去で正規化した上で 3 ブリッジ絶対パスと一致したら `.disabled.ts` / `.disabled.tsx` の絶対パスを返す。

### 1.2 サーバー / DB / 永続・補助層の接続
- **`lib/roomKinds.ts`**:
  - `publicRoomTitles`（14 種目）を定義し、`export type RoomKind = keyof typeof publicRoomTitles | 'uno'`。
  - `export const roomTitles: Partial<Record<RoomKind, string>> = { ...publicRoomTitles, ...unoRoomTitles }`
  - `export const roomKinds = Object.keys(roomTitles) as RoomKind[]`
- **`lib/friends/active.ts`**:
  - 旧 `ongoing` / `available` 定数を削除し、`export function ongoingSql()` と `export function availableSql()` に置換（内部で `unoOngoingFilter()` を連結）。
  - 呼び出し元 6 ファイルすべてを更新: `lib/rooms.ts`, `lib/roomTable.ts`, `lib/speed/room.ts`, `lib/tag/invites.ts`, `lib/tag/room.ts`, `lib/friends/store.ts`。
- **`lib/rooms.ts`**:
  - `./uno/room.ts` の値 import を `./uno/serverBridge.ts` へ置換（`type UnoRoom` のみ `import type`）。
  - `replySnapshot(row, state, identity, cmd)` ヘルパーを用意し、`snapshot(...)` が `null` を返したら必ず `failure('missing', 404)` を返す（HTTP 200 `null` を防止）。既存の全 `reply(snapshot(...))` 箇所を `replySnapshot(...)` へ置換。
  - `hasValidRoomVersion`: `isUnoState(state)` なら `unoHasRoomVersion(cmd)`。
  - `hasValidCreateVersion`: `isUnoKind(cmd.kind)` なら `unoHasCreateVersion(cmd)`。
  - `answerInvitation`: `JSON.parse(row.state)` 直後、`hasValidRoomVersion` および当事者チェックより**前**に `if (isUnoState(state) && !isUnoEnabled()) return failure('inviteGone', 404)`。`acceptInvite` 内の `joinUno` も `serverBridge` 経由。
  - `handle` の `create` / `invite`: `if (isUnoKind(cmd.kind) && !isUnoEnabled()) return failure('invalid')` を `hasValidCreateVersion` より前に配置。L147 の `cmd.kind !== 'uno'` も `!isUnoKind(cmd.kind)` へ置換。`createUno` は `serverBridge` 経由。
  - `handle` の 6 桁コード経路: `if (isUnoState(state) && !isUnoEnabled()) return failure('missing', 404)` を `read`/`join`/`move`/`resign`/`next`/`tick`/`cancel` 全 7 op の手前に配置。`unoRequest` は `serverBridge` 経由。
- **`lib/friends/store.ts`**:
  - `ongoingSql()` を使用。重複する JS 側 `'uno'` フィルタは置かない。
- **`lib/player/records.ts`**:
  - `../uno/result.ts` の値 import を `../uno/serverBridge.ts` へ置換。
  - `if (isUnoRecordKey(key)) return validUnoRecordEntry(item)`。
  - `banbiyori-seat-v1` の許可判定を `if (!isUnoEnabled() && isUnoSeatKind(data?.game?.kind)) return false` の後に `if (key === 'banbiyori-seat-v1' && (isUnoSeatKind(data?.game?.kind) || ['mahjong','daifugo','poker','memory','billiards','bowling','speed','tag','hockey'].includes(data?.game?.kind)))` へ変更する（`'uno'` リテラルを置かずに、有効時は通り無効時は拒否される）。
- **`lib/player/guestCleanup.ts`**:
  - `../uno/clientBridge.ts` の `unoGuestKeyPattern` を使って正規表現を構築: `new RegExp('^banbiyori-(?:result|bowling|billiards|' + unoGuestKeyPattern + 'memory|speed|tag|hockey|hk-film|drill(?:-stats|-seat)?)-v1-')`。
- **`lib/roomResume.ts`**:
  - `import { roomTitles } from './roomKinds.ts'` を追加。`./uno/records.ts`・`./uno/result.ts` の値 import を `./uno/clientBridge.ts` へ置換（`UnoSnapshot` のみ `import type`）。
  - `loadRoom()`: 期限切れ判定（`clearRoom(resume)`）より**前**に `if (!unoEnabledFlag && resume && !(resume.game.kind in roomTitles)) return { resume: null }`（`'uno'` リテラルを置かずに除外）。これにより未期限・期限切れ問わず保存済み `banbiyori-seat-v1` を暗黙削除しない（L-015）。
  - `roomSummary(room = loadRoom().resume)`: `!room || (!unoEnabledFlag && !(room.game.kind in roomTitles))` なら `null` を返す（`roomSummary` へ直接 UNO の `Resume` を渡された場合も除外）。
  - `unoVotePending`（旧 L208）と `rememberRoom`（旧 L280）の `'un' in room` を `unoRoomIsUno(room)` へ置換。
  - **`rememberRoom(room)` の先頭（`isTableRoom` より前）**に `if (!unoEnabledFlag && !(room.game.kind in roomTitles)) return false` を追加し、無効時に UNO の `Live` を渡されても L295 以降へ落ちて座席を書き込まないようにする（L-015）。`keepUnoSeat()`・`rejectUnoRematch()`・`unoVotePending()` は `!unoEnabledFlag` 時に即 `false` を返す。
- **`app/roomPoll.ts`**:
  - 旧 `isUnconfirmedUnoResolved` と `type UnconfirmedUno` を削除し（本体は `lib/uno/clientBridge.ts` の `unoPollResolved` へ移動）、`pollDelayFor` は `const unoDelay = unoRoomIsUno(snapshot) ? unoPollInterval(snapshot) : null; if (unoDelay !== null) return unoDelay` とし、null 絞り込みと既存間隔維持を両立する。
- **`app/roomClient.ts`**:
  - リクエスト本文を `{ ...fields, op, token: player?undefined:ticket, edition:2, mj:1, df:1, pk:1, hk:1, tg:1, sp:1, mm:1, bl:1, bw:1, ...unoRequestFlag }` に変更。
- **`app/friendPanel.ts`**:
  - `invites` マップへ `...unoFriendInviteMap` を展開（`'un-friend': 'uno'` 直書きを除去）。
  - 12 行目のラベルを `const label = kind ? (roomTitles[kind] ?? '') + (kind === 'go' ? ' ' + goSize + '路' : '') : ''` にする。

## 段階 2: UI・CSS・Vite ビルド境界

### 2.1 UI ブリッジ作成（設計書 §4.2 と完全一致）
- **`app/LevelPicker.tsx`**（循環依存解消の新規切り出し）:
  - `app/Solo.tsx` の `Bot` と `LevelPicker` を `app/LevelPicker.tsx` へ切り出し、`app/Solo.tsx`（再 export）と `app/uno/Setup.tsx` の両方から参照する。これにより `Solo.tsx → uiBridge.tsx → uno/Setup.tsx → Solo.tsx` の循環 import を防ぐ。
- **`app/uno/uiBridge.tsx`**（有効版）:
  - `import './uno.css'`
  - re-export: `UnoCard`, `UnoArt`, `Uno`, `export { Online as UnoOnline } from './Online'`, `UnoFields`, `UnoPast`
  - `export function renderUnoArt(kind: RoomKind): ReactNode`（`kind === 'uno' ? <UnoArt/> : null`）
  - `export function renderUnoPast(record: UnoResult, key: string): ReactNode`（`<UnoPast key={key} r={record}/>`）
  - `export function UnoHelpSection()`（`Guide.tsx` の UNO 節 JSX）
  - `export function UnoSoloEntry({ open }: { open: () => void })`（`Solo.tsx` の UNO ボタン JSX）
  - `export function UnoTutorialCourse({ open }: { open: () => void })`（`Tutorial.tsx` の UNO ボタン JSX）
  - `export function UnoFriendFields(props: { selected?: RoomKind; disabled: boolean; settings: UnoOptions; change: (next: UnoOptions) => void })`（`selected === 'uno'` 時のみ `<UnoFields mode="friend" .../>` 描画）
  - `export function UnoPanelView({ panel, t, sound, blocked }: { panel: Panel; t: Table; sound: GameSound; blocked: boolean })`（内部で `isUnoPanelName(panel)` ガードし `<Uno initial={panel} .../>` 描画）
  - `export function isUnoPanelName(panel: unknown): panel is UnoPanel`（`panel === 'uno' || panel === 'uno-cpu' || panel === 'uno-learn'`）
  - `export const unoEnabled = true`
  - `export const unoGameCount = 16`
  - `export const unoVsCount = 15`
  - `export const unoResultsGridClass = 'grid-16'`
  - `export const unoRecordHelpSuffix = 'UNOはCPU戦とオンライン対戦の勝敗・順位・獲得点を保存します。'`
  - `export const unoRecordNote = 'UNOはCPU戦とオンライン対戦の勝敗・順位・獲得点を記録します。'`
  - `export const unoFriendExitPrompt = 'フレンド一覧を開くとUNOを終了します。'`
  - `export const unoResultLabel = 'UNO'`
- **`app/uno/uiBridge.disabled.tsx`**（無効版）:
  - 上記と完全同名の型・シグネチャで、`null` / `''` / `false` / `15` / `14` を返す最小スタブ。`app/uno/*` や CSS や `'uno'`/`'UNO'` 実行時リテラルを一切含まない。

### 2.2 各 UI・CSS 接続（禁止リテラル完全除去）
- **`app/globals.css`**: `@import "./uno/uno.css";` を削除。
- **`app/uno/uno.css`**: `app/results.css` から `.past-game.uno .past-info small` と `.result-game.uno,.record-view.uno{--color:#ff8f70}` を移動。
- **`app/results.css`**: UNO 導入前の 15 ボタン既定値（`.record-view .result-games{grid-template-columns:minmax(0,.76fr) repeat(7,minmax(0,1fr))}`・`.result-game.all{grid-row:span 2;grid-template-rows:1fr auto}`・`.all-icon{height:100%}`（通常・`≤574px`）・`≤365px` `.result-games{grid-template-columns:repeat(3,minmax(0,1fr))}`）へ戻し、16 ボタン配置を `.record-view.grid-16` 配下へ定義。`app/results.css` から `uno` 文字列を完全除去。
- **`app/BoardApp.tsx`**:
  - `./uno/Art`・`./uno/Uno`・`./uno/Online` の値 import を `./uno/uiBridge` へ変更。
  - L153: `roomTitles[t.resume.game.kind] ?? ''`。L280 `arenaLayer`: `t.uno?.paired ? t.uno.table + '-' + t.uno.round : ...`（`'uno-'` 接頭辞不要）。
  - `t.show('uno-learn')` / `t.show('uno-cpu')` / `t.show('uno')` / `'uno-cpu'` / `'uno-learn'` / `'フレンド一覧を開くとUNOを終了します。'` を直接書かず、`uiBridge` の `UnoCard`, `UnoOnline`, `UnoPanelView`, `unoFriendExitPrompt`, `isUnoPanelName`, および `t.openUno` / `t.openUnoLearn` / `t.openUnoCpu` 経由にして、公開バンドルから `'uno-cpu'` / `'uno-learn'` / `'UNO'` を完全除去する。
- **`app/Pieces.tsx`**: `Art` の `if (kind === 'uno') return <UnoArt/>` を `const uno = renderUnoArt(kind); if (uno) return uno`（`uiBridge` から import）へ置換し、`'uno'` リテラルを排除する。
- **`app/Solo.tsx`**: `Bot` / `LevelPicker` を `./LevelPicker` から import + re-export し、`<UnoSoloEntry open={t.openUnoCpu} />` を使用（`'uno-cpu'` リテラル無し）。
- **`app/Tutorial.tsx`**: `<UnoTutorialCourse open={uno} />` を使用（`'UNO'` 文言無し）。
- **`app/FriendControls.tsx`**:
  - `gameLabel`（L27）: `(roomTitles[i.kind] ?? '') + (i.size ? ' ' + i.size + '路' : '')`
  - L128 / L142: `roomTitles[kind] ?? ''` / `selected ? (roomTitles[selected] ?? '') + ...`
  - L136: `<UnoFriendFields selected={selected} disabled={f.busy} settings={uno} change={configureUno} />`
  - L141: `isUnoGameKind(selected) ? uno : selected === 'poker' ? poker : { ...options, rules: t.df.rules }`
- **`app/Friends.tsx`**:
  - L113: `isUnoGameKind(kind) || kind === 'daifugo' || kind === 'poker' ? options : kind === 'mahjong' ? {people:2,level:'normal',format:format??'single'} : undefined`。
- **`app/FriendWaiting.tsx`**: `roomTitles[game.kind] ?? ''`。
- **`app/Share.tsx`**: `roomTitles[live.game.kind] ?? ''` と `unoRoomIsUno(live)`。
- **`app/Results.tsx`**:
  - L23: `readUno`, `unoSummary`, `isUnoGameKind`, `unoScopeKind`, `type UnoResult` の import 元を `../lib/uno/clientBridge`、`renderUnoPast`, `unoEnabled`, `unoResultsGridClass`, `unoRecordNote`, `unoResultLabel` を `./uno/uiBridge` へ変更。
  - L42 (`vsOnly`): `isUnoGameKind(kind) || ['bowling','billiards','memory','speed','tag','hockey','daifugo','poker'].includes(kind)`
  - L44 (`name`): `kind === 'all' ? '全ゲーム' : (roomTitles[kind] ?? '')`
  - L88-89 (`caption` / `thead`): `isUnoGameKind(kind)` を使用。
  - L95: `isUnoGameKind(kind) ? [2,3,4].map(...)`
  - L107: `unoResultLabel` を `label` に使用。
  - L159: `roomTitles[kind] ?? ''`。
  - L181・L203: `uno.map(record => ({ source: 'extraCard' as const, record }))` のように `'uno'` リテラルを避け、`renderUnoPast(r, 'ec-' + r.id)` で描画（無効時は `uno` が常に `[]` かつ `renderUnoPast` が `null`）。
  - L220: `useState<Scope>((t.uno && unoScopeKind) || (t.pk.active ? 'poker' : ...))`。
  - L245 (`action`): `isUnoGameKind(kind) || kind === 'bowling' || ...`。
  - L249: `className={'record-view ' + kind + (unoResultsGridClass ? ' ' + unoResultsGridClass : '')}`。
  - L267: `{(unoEnabled && (isUnoGameKind(kind) || uno.length > 0)) && unoRecordNote}`。
- **`app/Guide.tsx`**: `全{unoGameCount}ゲーム` と `<UnoHelpSection/>`。
- **`app/Player.tsx`**: `{unoVsCount}種類の対戦ゲーム` と `unoRecordHelpSuffix`。
- **`app/useTable.ts`**:
  - L3: `isUnconfirmedUnoResolved`・`type UnconfirmedUno` の import 元を `../lib/uno/clientBridge`（`unoPollResolved`, `type UnconfirmedUno`, `unoEnabledFlag`, `unoRoomIsUno`, `unoCreateFields`, `unoPanelKey`, `isUnoGameKind`）へ変更。
  - `openUno = () => { const key = unoPanelKey('menu'); if (key) show(key) }`, `openUnoCpu = () => { const key = unoPanelKey('cpu'); if (key) show(key) }`, `openUnoLearn = () => { const key = unoPanelKey('learn'); if (key) show(key) }` を追加し、`return`（L547）へ公開。
  - `createUno`: `const fields = unoCreateFields(options); if (!fields) return; void connect('create', token(), fields)`。
  - `'un' in ...` 全 10 箇所（L54, 204, 205, 229, 248, 257, 260, 308, 382, 514）を `unoRoomIsUno(...)` へ置換。
  - L364 の `current.game.kind !== 'uno'` を `!(unoEnabledFlag && isUnoGameKind(current.game.kind))` へ置換。
  - `submitUno`・`unconfirmedUno`・`agreeNext`・`verifyUno` 分岐は `unoEnabledFlag` / `unoRoomIsUno` / `unoPollResolved` でガード。

### 2.3 Vite 設定・公開ビルド隔離
- **`vite.config.ts`**:
  - `const enableUno = command === 'serve' && process.env.BANBIYORI_ENABLE_UNO === '1'`（`command === 'build'` は常に `false` 固定・fail-closed）。
  - `define: { __BANBIYORI_ENABLE_UNO__: JSON.stringify(enableUno) }`
  - `!enableUno` 時に `enforce: 'pre'` プラグインを追加し、`resolveId(source, importer)` で `resolveDisabledUnoBridge(source, importer)` を呼ぶ。
- **`scripts/build-verified.sh`**:
  - 先頭で `if [[ "${BANBIYORI_ENABLE_UNO:-}" == "1" ]]; then echo "BANBIYORI_ENABLE_UNO=1 is forbidden for public builds." >&2; exit 1; fi` と `unset BANBIYORI_ENABLE_UNO`。

## 段階 3: 配布スクリプト・テスト更新・全検証

### 3.1 配布スクリプト更新
- **`scripts/service-worker.js`**: `games` マップから `uno:'UNO'` を削除。
- **`scripts/shell.mjs`**:
  - `export async function buildShell({ includeUno = false, writePublic = true, privateOut = undefined } = {})` を実装。
  - `define: { '__BANBIYORI_ENABLE_UNO__': JSON.stringify(includeUno === true) }` と `!includeUno` 時の esbuild `onResolve` プラグイン（`resolveDisabledUnoBridge`）を適用。
  - `writePublic: false` 時は `public/` 配下の 6 ファイル（`cpu-v1.js`, `review-v1.js`, `hint-v1.js`, `offline.html`, `licenses.txt`, `sw.js`）を一切書かず、戻り値 `{ html, bundleId, cache: null }` を返す。`privateOut` 指定時のみそのパスへ `html` を書く。
  - `import.meta.url` CLI ガードを追加。
  - CLI 通常実行は常に `{ includeUno: false, writePublic: true }`（環境変数無視）。
  - CLI `--private-out <path>` は `process.env.BANBIYORI_ENABLE_UNO === '1'` 必須かつ `rel === '' || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep))`（`rel = path.relative(path.resolve('public'), path.resolve(privateOut))`）で `public/` 配下・`public` 自身への出力を厳密に拒否し、それ以外の引数・値欠落は非ゼロ終了。
- **`scripts/standalone.mjs`**:
  - `export function standaloneFile(manifest, includeUno = false)`（`true` 時は `-uno.html`）。
  - CLI に未知引数（`--include-uno` を含む）が渡されたら非ゼロ終了。
  - `const includeUno = process.env.BANBIYORI_ENABLE_UNO === '1'`。
  - 無効時: **`covers`（`reversi.webp` 等）読込より前に** `public/offline.html` を読み込み `assertNoPublicUnoLeaksInText(html, 'public/offline.html')` で検証してから `outputs/board-game-<ver>.html` を出力（`ENOENT` での偽陽性合格を防止）。
  - 有効時: `const { html } = await buildShell({ includeUno: true, writePublic: false })` を使って `outputs/board-game-<ver>-uno.html` を出力。
- **`android/build.ps1`**:
  - `[switch]$IncludeUno` を追加。
  - 任意 `cwd` 実行に備え `Push-Location $root` / `try { ... } finally { Pop-Location }` で包む。
  - 既定: `node scripts/check-public-uno.mjs public/offline.html` の直後に `Confirm-BanbiyoriCommand 'check-public-uno'` を呼び、通過時のみ `public\offline.html` をコピーして `outputs\board-game.apk` を出力。
  - `-IncludeUno`: `public\offline.html` を `$stage\assets` へコピーせず、`try/finally` で `$prev = $env:BANBIYORI_ENABLE_UNO; $env:BANBIYORI_ENABLE_UNO = '1'` → `node scripts/shell.mjs --private-out "$stage\assets\offline.html"` ＋ `Confirm-BanbiyoriCommand 'private shell'` → `finally` で `$prev` が `$null` なら `Remove-Item Env:BANBIYORI_ENABLE_UNO`、それ以外は復元し、`outputs\board-game-uno.apk` を出力。

### 3.2 ドキュメント・テスト更新
- **`README.md`**: 公開版を全 15 ゲーム（対戦 14 種目）へ更新し、UNO は権利関係で既定無効・手元フラグ `BANBIYORI_ENABLE_UNO=1` 限定（ローカル開発・`outputs/board-game-1-35-0-uno.html`・`outputs/board-game-1-35-0-uno.apk` の生成手順）と明記。
- **新規 `test/uno-gate.mjs`**:
  - 無効境界値（未設定・`'0'`・`'false'`・`'true'`・`' 1 '`・`'1\n'`・`' 1'`・`'1 '`）で `isUnoEnabled() === false`、有効子プロセス（`BANBIYORI_ENABLE_UNO='1'`）で `true`。
  - 子プロセス含む補助モジュール確認: `lib/roomKinds.ts`（無効 14 / 有効 15）、`lib/player/guestCleanup.ts`（無効で `banbiyori-uno-v1-*` `false`・`banbiyori-result-v1-*` `true` / 有効で `true`）、`lib/roomResume.ts`（`openBook` ありで未期限・期限切れとも `kind: 'uno'` の `banbiyori-seat-v1` を消さずに `loadRoom()`/`roomSummary()` が `null` を返すこと、`rememberRoom`/`keepUnoSeat`/`rejectUnoRematch`/`unoVotePending` が `false`）、`app/friendPanel.ts`、`app/roomClient.ts`（本文に `un` が無いこと）。
  - `lib/uno/serverBridge.disabled.ts` 単体: `createUno === null`, `joinUno === undefined`, `unoRequest` が 404 JSON `{error:'missing'}`＋`Cache-Control: no-store`, `unoSnapshot === null`, `isUnoRecordKey === false`, `validUnoRecordEntry === false`, `unoHasCreateVersion === false`, `unoHasRoomVersion === false`。
  - 無効時 API 奥層テスト（L-8062 / L-187）: `create`/`invite`（`un:1` 有無両方 400 `invalid`・DB 0 件・通知 0 回）、`answerInvitation` 全 4 op（`un:1` なし／非当事者＋`un:1` 両方 404 `inviteGone` — **不存在 `inviteId` の応答本文・`message`・`Cache-Control: no-store` と一致**）、6 桁コード全 7 op（`cancel` 含む・`un:1` 有無・参加者/非参加者すべて 404 `missing` — **不存在 `code` の応答本文・`message`・`Cache-Control: no-store` と一致**）、`active.ts`・`friendsApi` `{ op: 'list' }`（期限の新しい未終了 UNO 行と期限の古い有効な `chess` 行を同関係に置き `chess` が返り UNO 行は DB に残ること、および別ゲームの新規招待・再戦が成功すること）、`validEntry`（`revision:0` の有効 9 キー UNO 成績と有効 `banbiyori-seat-v1` `kind:'uno'` の両方 `false`）。
  - `scripts/shell.mjs --private-out` の無効値・`public/` 配下拒否。
  - `scripts/standalone.mjs` の未知引数（`--include-uno`）拒否、および **`mkdtemp` の一時 `cwd`** を使った汚染 `public/offline.html` 拒否テスト（stderr に禁止マーカー検出メッセージが出ることを検証し、`ENOENT` 偽陽性を防止）。
  - `scripts/build-verified.sh` が `BANBIYORI_ENABLE_UNO=1` で非ゼロ終了することの確認（Git Bash 経由）。
  - 公開成果物（`public/offline.html`, `public/sw.js`, `dist/client/`, `dist/server/`, `outputs/board-game-1-35-0.html`, `outputs/board-game-1-35-0.apk` 内 `assets/` 全 `.js`/`.css`/`.html` — PowerShell `System.IO.Compression.ZipFile` で展開読取）の §5.1 検査、および個人用成果物（`outputs/board-game-1-35-0-uno.html`, `outputs/board-game-1-35-0-uno.apk` 内 `assets/offline.html`）の含有確認。
- **既存テスト更新**:
  - `test/jigsaw-assets.mjs`: `app/Guide.tsx` の `全{unoGameCount}ゲーム` と `app/uno/uiBridge.disabled.tsx` の `unoGameCount=15`（`=== lobbyGames.length`）の整合検査へ更新。
  - `test/uno-srp.mjs`: `app/roomPoll.ts` の `isUnconfirmedUnoResolved` テストを `lib/uno/clientBridge.ts` の `unoPollResolved`（`BANBIYORI_ENABLE_UNO=1` で検証）へ更新。
  - `test/lobby-games.mjs`（ヘルパー。実行は `test/lobby-games-check.mjs`）, `test/hockey-results.mjs`, `test/memory-online-browser.mjs`, `test/speed-online-browser.mjs`, `test/speed-release-browser.mjs`, `test/tag-browser.mjs`, `test/push-worker.mjs`: 公開 15 ゲーム（対戦 14 種目）既定。
  - `test/push.mjs`: 無効時 14 種目通過＋`uno` 招待 400 `invalid`/通知 0 回、有効時 15 種目通過。
  - `test/speed-browser-tools.mjs`: `fixture({ includeUno = false } = {})`＋`__BANBIYORI_ENABLE_UNO__` と `!includeUno` 差し替えプラグイン（`resolveDisabledUnoBridge`）。
  - `test/uno-browser.mjs`, `test/uno-online-browser.mjs`: `fixture({ includeUno: true })`（実行時は `$env:BANBIYORI_ENABLE_UNO='1'`）。
  - `test/uno-release.mjs`: 公開 `public/offline.html`・`public/sw.js` の禁止マーカー 0 件検査へ反転。
  - `test/uno-release-browser.mjs`: `standaloneFile(manifest, false)`（15 ゲーム・UNO なし）と `standaloneFile(manifest, true)`（16 ゲーム・チュートリアル・CPU OK）の両方を WebKit で検証。

### 3.3 検証コマンド（PowerShell・実行順序固定）
先頭で親シェルの残留フラグをクリア（L-752）:
`Remove-Item Env:BANBIYORI_ENABLE_UNO -ErrorAction SilentlyContinue`
1. `npx tsc --noEmit`
2. `npm run lint`
3. `node scripts/shell.mjs`（`public/offline.html` と `public/sw.js` の SHA-256 を控える）
4. `node scripts/standalone.mjs`
5. `pwsh -NoProfile -File android/build.ps1` → `Copy-Item outputs/board-game.apk outputs/board-game-1-35-0.apk -Force`
6. `try { $env:BANBIYORI_ENABLE_UNO='1'; node scripts/standalone.mjs } finally { Remove-Item Env:BANBIYORI_ENABLE_UNO -ErrorAction SilentlyContinue }`
7. `pwsh -NoProfile -File android/build.ps1 -IncludeUno` → `Copy-Item outputs/board-game-uno.apk outputs/board-game-1-35-0-uno.apk -Force`
8. `public/offline.html`・`public/sw.js` の SHA-256 が手順 3 と完全一致することを確認
9. `try { $env:BANBIYORI_ENABLE_UNO='1'; npm run build } finally { Remove-Item Env:BANBIYORI_ENABLE_UNO -ErrorAction SilentlyContinue }`（公開ビルドが環境変数に汚染されず `dist/` に UNO 禁止マーカーが 0 件になることを実証）
10. 無効時単体テスト: `node --experimental-strip-types --test test/uno-gate.mjs test/uno-release.mjs test/memory-release.mjs test/jigsaw-assets.mjs test/lobby-games-check.mjs test/push.mjs test/push-worker.mjs test/guest-records.mjs test/guest-cleanup.mjs`
11. 有効時単体テスト: `try { $env:BANBIYORI_ENABLE_UNO='1'; node --experimental-strip-types --test test/uno-cards.mjs test/uno-game.mjs test/uno-cpu.mjs test/uno-records.mjs test/uno-rooms.mjs test/uno-srp.mjs test/push.mjs } finally { Remove-Item Env:BANBIYORI_ENABLE_UNO -ErrorAction SilentlyContinue }`
12. WebKit ブラウザテスト: `uno-release-browser.mjs`、`try { $env:BANBIYORI_ENABLE_UNO='1'; node --experimental-strip-types test/uno-browser.mjs webkit; node --experimental-strip-types test/uno-online-browser.mjs webkit } finally { Remove-Item Env:BANBIYORI_ENABLE_UNO -ErrorAction SilentlyContinue }`、回帰 `hockey-results.mjs` / `memory-online-browser.mjs` / `speed-online-browser.mjs` / `speed-release-browser.mjs` / `tag-browser.mjs`。
