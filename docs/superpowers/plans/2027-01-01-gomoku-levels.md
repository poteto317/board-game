# 五目並べのレベル1〜10 実装計画

設計: [五目並べのCPUのレベル1〜10](../specs/2027-01-01-gomoku-levels-design.md)。担当者が順に実装する。各タスクは失敗するテスト、実装、対象テストの順で進める。コミットは全体の検証とレビューの後に分ける。知見 L-8694、L-8700、L-8695、L-8589、L-8505、L-7968、L-537、L-942、L-543、L-8590、L-236 を適用する。

Node.js 22で `node --experimental-strip-types --test <ファイル>` を使う。

## 1. 共通化（チェスの結果を変えない） — `lib/cpu/stagedLevels.ts`、`scripts/levels/`

- `lib/cpu/stagedProfile.ts`: `stagedProfile({prefix,field,stages,interval})` が `{index(id):number,strength(id):Strength,stageOf(n,draw):number}` を返す。`field` は `'chessId'|'gomokuId'`。`chessProfile.ts` の `profileIndex`・`profileStrength`、`chessSearch.ts` の `stageOf` はこれを使い、公開名と結果を保つ。
- `lib/cpu/stagedLevels.ts`: `stagedLevels(profile,order,catalog)` が `{at,rank,name,history,isProfile,policy}` を返す。`chessLevels.ts` の公開関数（引数で順位と台帳を差し替えられるものも含む）はこれに置き換え、シグネチャを保つ。エラー文はゲーム名を含まない共通の文にする。
- `scripts/levels/`: チェスの `match`（`trialRandom`・`game`・`duel`）、`rating`、`rounds`、`trials`、`publication`、`batches`、`calibrate`、`league` を移す。ゲームごとの違いは `setup` オブジェクトで受け取る: `{game,label,start,decideMove,limits,bands,interval,stages,index,strength,batches,fingerprint}`。順位と台帳のファイル名は `game` から作る。
  - 開始局面、着手、`label` は `clock.json` を読まない `scripts/<game>/player.mjs` に置き、`calibrate` はこれだけを使う。共通の `calibrate` は終了条件と `limits` の作り方を引数で受け取る。チェスは4局と `normal` の換算式（`255/840`）を保つ。
  - `hash`・`planHash`・`checkPanels(setup)`・`checkLevels(setup,levels)`・`makePlan(setup,levels)`・`pilotSetting(setup)` と、共通の固定位置・区分は `scripts/levels/plan.mjs` に置く。相手の検査は従来IDを拒否する `index` を使い、`nextCatalog` は `strategyId(strength(id))` で判定する。
  - 動作の指紋の手順は `scripts/levels/fingerprint.mjs` に置き、各 `setup.mjs` は局面、段の表、探索を渡す。検定に使わない予備対局と総当たりは `surveys.mjs` に置く。チェスは項目の順（`levels,bands,limits,interval,stages,behaviour`）と指紋の鍵 `fingerprint` を変えない。
  - 判定と段の抽選の数式は形を変えずに移す。`stageOf` は旧式と境界値で照合する。
  - `label` はチェスが `chess-55`、五目並べが `gomoku-56`。乱数の鍵は今と同じ文字列になる。
  - `rating` の `testKey(label,round,test)`・`taskOf(...,label)`・`certify(evidence,label)`、`trials` の `verify(setup,work,jobs,save)`・`replay(setup,evidence,index,jobs)`、`publication` の `publish(setup,...)`・`checkRelease(setup,...)`・`readRelease(setup,...)` のように、最初か最後の引数で受け取る。
  - Workerは `scripts/<game>/batches.mjs` が `setup` を渡して起動する。
- `scripts/chess/` には `setup.mjs`（従来の `plan.mjs`）、`player.mjs`、`batches.mjs`、`calibrate.mjs`、`league.mjs`、`clock.json`、`results/` を残す。コマンドと引数は変えない。
- テスト: `test/chess-rating.mjs`・`test/chess-levels.mjs` は呼び出し方だけを新しいモジュールに合わせ、検査の内容は減らさない。チェスの `check` と、`replay` 3件（共通の相手、直接対決、「強い」との対戦から1件ずつ）が通り、`scripts/chess/results`・`clock.json`・`chessOrder.ts`・`chessCatalog.json` に差分が無い。

## 2. 盤面 — `lib/cpu/gomokuBoard.ts`、`test/gomoku-engine.mjs`

- `class GomokuBoard`: `load(cells,turn)`、`play(i)`、`undo(i)`、`find(player,least)`、`kind`・`order`・`count`・`value`・`lo`・`hi`・`ply`。`shape`・`threat` の番号表。
- テスト: 乱数で進めた対局の全局面で、差分更新した値が読み込み直した値と一致し、取り消しで完全に戻る。全交点の `five` が `lib/game.ts` の勝敗と一致（6つ以上、盤の端、途中の空きを含む）。四・両方に伸びる四・三の判定を、実際に石を足して五になる交点を数える単純な実装と照合する。黒白を入れ替えた盤で値が入れ替わる。

## 3. 探索 — `lib/cpu/gomokuSearch.ts`、`gomokuStages.ts`、`gomokuProfile.ts`

- `gomokuStages:readonly (Limits&{level:Level})[]`、`Limits={depth;nodes;fours;noise;random}`、10段。`searchGomoku(pos,limits,{random,time?,now?}):Decision&{depth;nodes;value}`、`gomokuMove(pos,n,options)`。
- 手の判定順は設計の1〜6。段の抽選は必ず1回だけ乱数を引く。時計は深さ1でも確認し（四を続ける読みの中も含む）、途中なら `quick` を返す。`time` を省くと時計を見ない。
- テスト: 五の完成、四の受け、両方に伸びる四、四を続ける勝ち、三の受け、盤の端、最後の1か所、石の無い盤。`fork`・`block` は `fiveTactic` を必ず満たす。探索が勝ちと判断した局面は、最強の段が受けても実際に勝つ。同じ乱数で同じ手。局面数の上限1で深さ1の手と `reply` なし。時間0では合法手を返して `reply` が無い（`search` の深さ1か `quick`）。四を続ける読みが長い局面を探し、深さ1の途中で切れる時計で合法手の `quick` を返す。`reply` は空いている交点で、着手と重ならない。盤がほぼ埋まった局面でも合法手を返す。深さ1の最大の局面数を、乱数で進めた多数の局面で測って記録する。

## 4. 戦略IDと順位 — `lib/cpu/gomokuLevels.ts`、`gomokuOrder.ts`、`gomokuCatalog.json`、`ladder.ts`、`level.ts`、`opponent.ts`、`engine.ts`、`worker.ts`、`lib/results.ts`、`lib/coach/explain.ts`

- 採用前は、段の仮決めの値から選んだ10個を仮の順位と台帳に置いて動かす。採用後にタスク5で差し替え、このタスクのテストを実行し直す。
- `Strength` に `gomokuId?:string`。`opponent.ts` の検証は「持っている戦略IDは高々1つで、そのゲームの台帳にあり、区分が一致」。`strategyId`・`strengthOf` は全IDの項目を1つの一覧から扱い、対人戦の成績が強さを持たない検査（`results.ts`）も同じ一覧を使う。
- `engine.ts`・`worker.ts`: チェスと同じく `{gomokuId,decision}` を返し、時間の上限は2,500ミリ秒。リバーシ、チェス、従来の応答は変えない。
- `explain.ts`: 五目並べの `search` の文を設計の文に変える。従来の「強い」、深さ1の段、必ず五目になる手の3種類で新しい文が出て、チェス・リバーシ・将棋の文が変わらないことをテストする。
- `test/chess-levels.mjs` の「五目並べに順位表は無い」という検査を、10段の順位表がある検査に直す。
- テスト `test/gomoku-levels.mjs`: 全段階の往復、不正な組み合わせの拒否（チェスのIDとの同時指定を含む）、順位から外れたID、設定・中断・再戦・一手戻す・成績・練習での保持、旧データの読み込み、Workerの応答と時間の上限、ゲームと実験の着手が同じこと、10段階すべてで解説付き練習を先後それぞれ最初から終局まで進め、毎手の保存と復元が一致すること。

## 5. 対局と判定 — `scripts/gomoku/`、`test/gomoku-rating.mjs`

- `setup.mjs`: 区間ごとの相手8種類、固定位置、区分、動作の指紋（代表的な5局面での全段と従来3種類の着手・値・局面数）。`calibrate.mjs` は「強い」の時間切れの手が100手以上集まるまで1局ずつ対局し、その手だけの中央値を `clock.json` に書く。`batches.mjs`、`league.mjs`、`README.md`。
- テスト: 共通部分の検査はチェス側で行う。五目並べ側は、固定位置と区分と相手の重複の拒否、乱数の鍵がチェスと重ならないこと、採用した記録の `check`、順位を書き換えた写しで `check` が失敗すること、計算量の集計が時間切れの手だけを使うこと。
- 手順:
  1. 10段を仮決めする。段0〜2は `easy`、3〜5は `normal`、6〜9は `hard` とし、設計の区分を作れる並びにする。
  2. ほかの処理を止めて「強い」の計算量を測る。続けて、各段の1手の平均・最大時間と局面数を、1局ずつの対局で測る。段9（`g1-9000`）は1手平均1秒以内、最大2.5秒未満に収まる一番上の設定にする。
  3. 段の表を確定し、区間ごとの相手8種類を決めて予備対局を行う。Lv.2・3と5・6は両端の得点率の三等分に近い候補、Lv.8は「強い」に8割前後勝つ候補、Lv.10は段9、Lv.9はLv.8とLv.10の中間にする。段の表を変えたら予備対局からやり直す。
  4. 固定して20件の確認対局を行う。3回不合格なら利用者へ報告する。
  5. 台帳は追記されるので、最初の採用の直前に `gomokuCatalog.json` を `[]` に戻す。採用して仮の順位を差し替え、台帳が順位の `g1-` のIDと一致することを確かめ、`gomoku-levels.mjs`・`gomoku-rating.mjs`・`coach` と成績のテストを実行し直す。
- 採用後に `check`、3件以上の `replay`、総当たり、実時間の対局を行う。

## 6. 画面 — `app/Results.tsx`、`Solo.tsx`、`Guide.tsx`、`layout.tsx`、`README.md`

- 設定・練習・局面からの練習は `ladderOf` に加えるだけで切り替わる。`Solo.tsx` の使わなくなった五目並べの説明文を消す。
- `Results.tsx`: ゲーム名の並びを定数にし、「全体」で追加した相手を「五目並べ Lv.N」とする。リバーシとチェスの表示は変えない。
- テスト `test/gomoku-levels-browser.mjs`: チェスの画面試験と同じ項目（幅320・390・1200px、4ボタン、スライダー、対局、中断と再開、再戦、成績、局面からの練習、解説付き練習、旧Worker、Workerなし、以前の成績、「全体」の行、44px以上、横のはみ出し）。`node scripts/shell.mjs` で生成し直してからChromeとWebKitで行う。画面試験は採用後の順位で行う。
- `test/results-browser.mjs` の、五目並べに未対局の行が並ぶ検査を、対局した相手だけが並ぶ検査に直す。
- 回帰として、チェスとリバーシの画面試験、`results-browser`・`results-layout`・`coach-browser`・`replay-browser`・`solo-layout` のうち存在するものを通す。

## 7. 通しの検証

- 配布用Workerの着手がソースと一致し、時間の上限内に返ることを確かめる。
- 残った「五目並べは3段階」という説明を、README、遊び方、紹介文、テストから探して直す。
- `node scripts/shell.mjs`、`node scripts/standalone.mjs`、全テスト、`tsc --noEmit`、`npm run lint`、`npm run build`、`node scripts/check-public-uno.mjs` を通す。
