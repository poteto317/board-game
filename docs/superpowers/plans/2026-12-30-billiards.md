# ビリヤードの実装計画

[仕様](../specs/2026-12-30-billiards-design.md) と [カード #41](https://scrum-board-ajs5phscdq-an.a.run.app/items/41?project=25) に従う。神経衰弱（`lib/memory/`、`app/memory/`、`test/memory-*`）の構成をまねる。各項目はテストを先に追加し、失敗を確かめてから実装する。コミットは開発フローのレビュー後。

気をつける知見: L-037、L-040、L-1344、L-1849（古い応答と再送）、L-7721（認可を入力検証より先に）、L-108、L-580（タイマーの破棄）、L-8555（成績の保存失敗）、L-060（実際の画面から操作するテスト）、L-7992（該当なし: 初期データを保存しない）。

## 1. 物理とルール（`lib/billiards/`）

型は次で固定する。

```ts
// physics.ts
export const table={w:1000,h:500,r:12}
export type Point={x:number;y:number}
export type Balls=(Point|null)[]          // 長さ16。0=手球、null=落ちている
export type Shot={dx:number;dy:number;power:number}
export type Trace={balls:Balls;potted:number[];first:number|null;frames:Balls[]}
export function simulate(balls:Balls,shot:Shot,record?:boolean):Trace
export function free(balls:Balls,at:Point,skip?:number):boolean
export function nearest(balls:Balls,at:Point):Point   // 塞がっていれば近くの空き
// game.ts
export type Group='solid'|'stripe'
export type Game={balls:Balls;players:1|2;turn:0|1;groups:[Group|null,Group|null];hand:boolean;shots:number;fouls:number;over:boolean;winner:0|1|null}
export type Move=Shot&{x?:number;y?:number}
export function rack(players:1|2,turn?:0|1,random?:()=>number):Game
export function validMove(g:Game,move:unknown):move is Move
export function shoot(g:Game,move:unknown,record?:boolean):{game:Game;trace:Trace;foul:boolean}|null  // 不正なら null
export function ownPotted(g:Game,seat:0|1):number   // 0〜7
```

- `shots` が0の間はブレイク。`hand` が真のときだけ `x`・`y` を受け付ける（省略時は現在の手球位置）。
- [ ] `test/billiards-physics.mjs`: 直進と停止、クッション反射、球の衝突で運動が移る、穴に落ちる、最初に当てた球、同じ入力なら同じ結果、必ず終了、球が重ならず台の外に出ない（乱数の入力を多数回）。
- [ ] `test/billiards-game.mjs`: 仕様のルールと反則の全分岐（手球を落とす、空振り、違う球、グループ決定、ブレイクの扱い、8番の勝ち・負け・戻し、ひとり用の早落ち、複数反則は1）、不正入力（非有限、単位でない向き、強さの範囲外と非整数、反則でないのに位置指定、重なる位置、台の外、終了後）。
- [ ] 実装して `node --test test/billiards-physics.mjs test/billiards-game.mjs` を通す。

## 2. CPU と練習

```ts
// cpu.ts  局面以外の情報を受け取らない
export function search(g:Game,level:Level,random?:()=>number):Generator<undefined,Move>
// lesson.ts
export function practice():{game:Game;shot:Shot}   // 1打で落とせる配置と、案内に使う狙い
```

- 候補は「自分が当ててよい球 × 6穴」のゴースト位置。`yield` は1候補ごと。強さで候補数・強さの段階・向きのずれを変える。
- [ ] `test/billiards-cpu.mjs`: 返す手は `validMove`、真っすぐ落とせる局面で落とす、8番を早く落とさない、手球を置ける局面、数局を最後まで打ち切れる。練習の配置は狙い通りに打てば落ちる。

## 3. 部屋と成績

- `session.ts`: 型と関数は次で固定する。投了は `match` を変えず `game.outcome` に `{winner,reason:'投了'}` を入れる。`last.before` は手球を置いた後の配置なので、`before` と `shot` だけで同じ動きを再生できる。

```ts
export type Outcome={winner:Side|null;reason:string}
export type Last={before:Balls;shot:Shot;n:number}
export type Round={game:{kind:'billiards';outcome:Outcome|null};match:Game;last?:Last;round:number;votes:Side[];finished?:Finish}
export function newRound(round:number):Round
export function act(r:Round,op:string,move:unknown,seat:Side,now:number):Round|'conflict'|'turn'|'invalid'
```
- `billiardsSnapshot` は `{bl:1,table,code,version,expires,seat,paired,invitation,opponent,game,board:Game,last,round,votes,finished}` を返す（`board` は `match` そのもの。伏せる情報は無い）。
- `room.ts`: `createBilliards(hostPlayer?,invited?)`、`billiardsSnapshot(row,r,id)`、`billiardsRequest(db,row,r,cmd,id,profile,now)`。状態の目印は `bl:1`。順序は、世代 → 卓 ID → 参加者 → 版 → 手番 → 入力（L-7721）。
- `lib/rooms.ts`・`roomHttp.ts`（`bl?:number`）・`roomKinds.ts`（`billiards:'ビリヤード'`）・`app/roomClient.ts`（`bl:1`、`LiveBilliards`）に接続。
- `result.ts`・`records.ts`: `{id,at,level,potted,rival,result}`、接頭辞 `banbiyori-billiards-v1-`。保存状態の判定は `memory/records.ts` と共通の `lib/resultBook.ts` に移して両方から使う。
- `lib/player/records.ts`、`guestCleanup.ts`、`lib/roomResume.ts`（神経衰弱の席の保持と解放を `mm` と `bl` の両方で使える形にする）。
- [ ] `test/billiards-rooms.mjs`: ゲスト参加、第三者・手番外・旧版・違う卓が不正な入力を送る場合、不正入力、再送、盤面の反映、投了、再戦と先手交代、招待と取消、閉鎖。
- [ ] `test/billiards-records.mjs`: 書式、重複防止、保存失敗中の再戦で結果と再保存が残る、ゲストは残さない。神経衰弱の成績テストが引き続き通る。

## 4. 画面（`app/billiards/`）

- `Art.tsx`（`BilliardsArt`、`BilliardsCard`）、`Billiards.tsx`（選択画面）、`Table.tsx`（SVG の台、狙い、手球の配置。縦長では90度回す）、`usePlayback.ts`（コマ送り。非表示と `paused` で止め、破棄で解除、世代が違えば捨てる）、`Controls.tsx`、`Arena.tsx`、`useLocal.ts`、`Local.tsx`、`Online.tsx`、`RecordStatus.tsx`、`billiards.css`。
- 接続先: `app/BoardApp.tsx`、`useTable.ts`（`bl-friend`、`createBilliards`、`submitBilliards`、応答消失時の取り直し）、`friendPanel.ts`、`Pieces.tsx`、`Solo.tsx`、`Tutorial.tsx`、`Results.tsx`、`useResults.ts`、`results.css`、`Guide.tsx`、`Player.tsx`、`globals.css`、`scripts/service-worker.js` の通知名。
- [ ] `test/billiards-browser.mjs`（Chrome と WebKit）: ホームから、練習、ひとり、CPU、1台の交代、手球の配置、ドラッグ・スライダー・キーボード、確認ダイアログと非表示中の停止、縦横で台が画面内、球の中心をタップできる、ドラッグだけでは打たない。
- [ ] `test/billiards-online-browser.mjs`: 2画面で参加、打つと両画面が同じ盤面、応答を落としても二重に打たない、古い照会が後から届いても戻らない、投了、再戦、成績。

### 画面の要件とテスト

画面の各項目は、先に下の確認を画面テストに書いて失敗を確かめ、実装して `node test/billiards-browser.mjs`、`node test/billiards-online-browser.mjs`（WebKit は引数 `webkit`）を通す。第2・3節も `node --test test/billiards-*.mjs`（画面テストを除く）で通す。

- [ ] 台: 球の番号、ストライプの白帯、球ごとの読み上げ名、狙いの線と最初に当たる球の位置の目安。
- [ ] 動きの軽減が有効なら再生せず結果を出す。効果音は共通設定に従う（無効なら鳴らさない）。
- [ ] 球が動いている間は、打つ操作、狙い、手球の移動を受け付けない。
- [ ] キーボード: 左右で向き（Shift で細かく）、上下で強さ、Enter で打つ。手球の切り替え中は矢印で移動し、重なる位置と台の外に置けない。
- [ ] 確認ダイアログと非表示で CPU と再生が止まり、戻ると続きから再開する。退出・再挑戦の後に前のタイマーや CPU の手が反映されない。
- [ ] ローカルの再挑戦は1番目の人から。ひとり・1台・練習は成績が増えない。
- [ ] オンライン: 打つ・投了・再戦の応答を落とし、取り直して反映を確認でき、未反映ならもう一度操作できる。ホームに戻って対局を再開できる。`bl` を持たない古い要求には更新を促すメッセージを返す（部屋テスト）。
- [ ] 部屋テスト: 招待制の席に番号で入れない、期限切れは見つからない。成績テスト: 部屋が失効しても未保存の結果と再保存が残る。球数は自分のグループで落ちた数で、未定なら0。

### 応答と中断の追加条件

- 神経衰弱が `mm` 限定で持つ再戦の保護（送信前に席を残す `keepMemorySeat`、`unconfirmedVote` の再照合、`noRematch` で仮の復帰先を戻す処理）を `bl` にも適用し、オンライン画面テストで確かめる。
- 古い照会の後着テストは、要求ごとに別の待ち合わせを使い、新しい応答を先に完了させてから古い応答を流す。版の比較を一時的に外すと落ちることを確かめる（L-1849）。
- `useLocal` と `usePlayback` の `paused` には、確認ダイアログ、非表示に加えて、アプリ全体の通知とログイン再確認（`blocked`）を含める。解除後に一度だけ再開することをテストする（L-580）。

## 5. 配布と完了

- [ ] ゲーム数の記述（13→14、対戦12→13）とテスト、README、`android/AndroidManifest.xml`（38、1.33.0）。`node scripts/shell.mjs`、`node scripts/standalone.mjs`、`android/build.ps1`。
- [ ] `node --test`（単体）、ESLint、`tsc --noEmit`、`npm run build`、単体版を通信遮断で操作。
