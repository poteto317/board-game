# チェスのレベル1〜10 実装計画

設計: [チェスのCPUのレベル1〜10](../specs/2027-01-01-chess-levels-design.md)。担当者が順に実装する。各タスクは失敗するテスト、実装、対象テストの順で進める。コミットは全体の検証とレビューの後に分ける。知見 L-8694、L-8695、L-8589、L-8505、L-537、L-942、L-543 を適用する。

Node.js 22で `node --experimental-strip-types --test <ファイル>` を使う。

## 1. 盤面処理 — `lib/cpu/chessBoard.ts`、`test/chess-engine.mjs`

- `class ChessBoard`: `load(fen:string)`、`moves(out:Int32Array,capturesOnly:boolean):number`（擬似合法手）、`make(move:number):boolean`（自分のキングが取られる手なら元に戻して `false`）、`unmake()`、`makeNull()`、`inCheck():boolean`、`lo`・`hi`（局面のハッシュ）、`half`（50手用）、`insufficient():boolean`。手は `from | to<<6 | 昇格<<12 | 種類<<15` の整数。
- `actionOf(move:number):Action` で `lib/game.ts` の座標（a8が0）に変換する。盤の番号も同じ並びにする。
- テスト: 初期局面と Kiwipete など公知の5局面のperftが既知の値と一致。乱数で進めた対局の全局面で、合法手、着手後のFENに相当する盤、チェック、戦力不足が chess.js と一致。取り消し後に盤とハッシュが元に戻る。差分更新したハッシュが読み込み直した値と一致。

## 2. 評価と探索 — `lib/cpu/chessEval.ts`、`lib/cpu/chessSearch.ts`、`lib/cpu/chessStages.ts`

- `evaluate(board:ChessBoard):number`（手番側から見た評価）。白黒を入れ替えた局面で値が一致する。
- `chessStages:readonly {level:Level;depth:number;nodes:number;noise:number;random:number}[]`、`interval=1000`。従来区分 `level` は商の段が持つ値で決まる。有効なIDは `0<=N<=(段数-1)*interval`。
- `searchChess(pos:Position,limits,options:{random:()=>number;time?:number;now?:()=>number}):Decision&{depth:number;nodes:number}`。`time` を省くと時計を見ない。
- `stageOf(n:number,draw:number):number` と `profileMove(pos,n,options):Decision`。段の抽選は必ず1回だけ乱数を引き、その後の乱数の順番をそろえる。
- 完全にランダムな手（`random`）は一手詰めの確認より後に判定し、一手詰めは必ず選ぶ。
- テスト: 一手詰め・二手詰め、只取りの回避、ステイルメイトの回避と利用、3回目の同一局面と50手の扱い、応手が合法、深さ2未満と `only`・`win`・`random` に `reply` が無い、局面数と時間の打ち切りで直前の深さの手を返す、同じ乱数で同じ手、浅い固定深さで枝刈りなしの探索と評価が一致。局面数の上限1、時間0、最初から期限切れの時計でも深さ1を読み終えた合法手を返し、`reply` が無い。`play` で進めた `pos.repeats` のキーと盤のハッシュの同一判定が、キャスリング権やアンパッサンだけが違う局面でも一致する。

## 3. 戦略IDと順位 — `lib/cpu/chessProfile.ts`、`chessLevels.ts`、`chessOrder.ts`、`chessCatalog.json`、`ladder.ts`、`level.ts`、`opponent.ts`、`engine.ts`、`worker.ts`

- `profileIndex(id:string):number`、`profileStrength(id):Strength`（区分は段の `level`）。上限ちょうどと1つ外をテストする。`Strength` に `chessId?:string` を追加。
- `ladder.ts`: `type Ladder={size:number;at(n:number):Strength;rank(cpu:Partial<Strength>):number|null;name(cpu):string;history(played:ReadonlySet<string|undefined>):Strength[]}`、`ladderOf(kind:string):Ladder|undefined`（リバーシとチェスだけ）。リバーシの既存関数の公開名と結果は保つ。
- `opponent.ts` の `isStrength`・`strengthOf`・`strengthKey`・`strengthName` を両IDに対応させる。両方のIDを持つ値、他のゲームのID、区分の不一致を拒否する。`results.ts` の `Result` と検証にも加える。
- `engine.ts`: `chessId` があれば `profileMove`。`worker.ts`: `chessId` の応答は `{chessId,decision}`、時間の上限は2,500ミリ秒。リバーシと従来の応答は変えない。
- テスト `test/chess-levels.mjs`: 全段階の往復、不正な組み合わせの拒否、順位から外れたIDの名前と着手、設定・中断・再戦・成績・練習での保持、旧データの読み込み、Workerの応答。順位は採用前の仮順位（予備の候補）で動かし、採用後に差し替える。

## 4. 対局と判定 — `scripts/chess/`、`test/chess-rating.mjs`

- `match.mjs`: `duel(a,b,key,index,limits):[number,number]`（aの白番・黒番の半点。0・1・2）。乱数は `key`・試行・席・手数・役割ごとに分ける。`calibrate.mjs` は「ふつう」「強い」の時計確認回数を `clock.json` に書く。
- `plan` は順位、相手、時計の確認回数、乱数の種、`chessStages`、`interval`、着手に関わるソース（盤面・評価・探索・段・従来の探索）のハッシュを持つ。どれかが違えば別の案とみなし、`verify`・`certify` は現在の値と照合する。
- `rating.mjs`: `newTests(plan)` が20件 `{type:'panel'|'direct',pair,band?,vs}` を作る。`report(test,round)` が `{trials,games,delta,logE,minLogE,threshold,pass}` を返す。`stakes` と対数平均はリバーシと共用する（`logMean` を公開するだけで動作は変えない）。`certify(evidence,{order,catalog})` が設計の検査を全件行う。
- `rounds.mjs`: 案の予約（排他ファイル、同じ案は同じ回、違う案は次の回、最新以外を拒否）。採用時に実測記録のハッシュを該当の回へ書き、`check` で照合する。
- `batches.mjs`・`league.mjs`: `pilot`・`freeze`・`verify`・`publish`・`check`・`replay`・`direct`・`clock`。`freeze` は候補の区分と固定位置を確かめる。`verify` は合格するか、共通の相手4,000試行・直接対決2,000試行に達したら止め、上限で未達なら不合格とする。`publish` は全バックアップを作ってから差し替える。`scripts/reversi/parallel.mjs` の `distribute` と `parallel` にWorkerファイルの `URL` の引数（省略時は今の値）を足して共用する。試行は番号順に確定し、確定した分だけ保存する。
- テスト: 判定値の手計算との一致、1相手だけで勝つ比較・負け越し・試行不足の不合格、回と合格線、並列数と再開によらない同じ度数、`certify` が順位・台帳・固定位置・割当・度数の改変をそれぞれ拒否、予約の4つの場合と同時更新、段の表だけが違う案が次の回になること、試行の上限、区分の不一致・相手の重複・不合格や欠けの拒否、違反時の終了コード、`replay` が記録と違う度数を検出すること、隣の試行と乱数列が重ならず長い思考で次の手の乱数がずれないこと、差し替えの途中で止まった状態を `check` が検出し復旧手順で戻せること。

## 5. 予備対局と確認対局

- 段の表を仮決めし、局面数と所要時間、従来の3種類との強さを測る。区間ごとの相手8種類を決め、両端の従来CPUの得点率を等分した目標値に近い候補を選ぶ。`pilot` は候補ごとの得点率を出力する。
- Lv.2・3、5・6、8〜10を固定し、20件の確認対局を行う。3回不合格なら利用者へ報告する。
- 採用した順位・台帳・実測記録を書き出し、`check` と、両端・「強い」を含む比較から選んだ3件以上の `replay` を通す。
- 総当たり（全45組、各10局）と、「強い」対 Lv.8〜10 の実時間の対局を、回の番号とともに参考記録にする。

## 6. 画面 — `app/LadderPicker.tsx`、`Solo.tsx`、`Practice.tsx`、`Results.tsx`、`Match.tsx`、`BoardApp.tsx`、`cpuTurn.ts`、`solo.css`

- `ReversiLevelPicker` を `LadderPicker({kind,cpu,choose})` に置き換える。ボタンの順位はゲームの順位表から作る。
- `cpuTurn.ts`: 応答のIDが選んだIDと違えば画面側で計算し直す処理を、両方のIDで使う。
- 「全体」の成績は、従来の3種類は合算行のまま、チェスの追加分は「チェス Lv.N」とする。
- 強さを写すときは `strengthOf`、集計のキーは `strengthKey` を使い、`reversiId` だけを読む箇所を残さない。ゲームの紹介の「N段階」も順位表から出す。
- 解説付き練習へ、設定画面で選んだ強さと手番をチェスでも引き継ぐ。
- テスト `test/chess-levels-browser.mjs`: 幅320・390・1200px、4ボタン、スライダー、対局、中断と再開、再戦、成績、局面からの練習、解説付き練習、旧Worker、Workerなし。目盛り1・4・7・10、初期値（通常はLv.4、解説付き練習はLv.1）、44px以上のボタン、横のはみ出し、以前の「ふつう」の成績、「全体」の行も確かめる。`node scripts/shell.mjs` で生成し直してから、ChromeとWebKitで行う。リバーシの同じ試験も通す。

## 7. 通しの検証

- 10段階すべてで、解説付き練習を開始から終局まで自動で進め、CPUの手が一度も拒否されず、毎手の保存と復元が一致することを確かめる（L-8694）。
- 配布用Workerの着手がソースと一致し、時間の上限内に返ることを確かめる。
- `README.md`・`app/Guide.tsx`・`scripts/chess/README.md` を更新する。
- `node scripts/shell.mjs`、`node scripts/standalone.mjs`、全テスト、`tsc --noEmit`、`npm run lint`、`npm run build`、`node scripts/check-public-uno.mjs` を通す。
