# チェスのレベル1〜10の対局記録

`lib/cpu/chessOrder.ts` の順位は、ゲームと同じ着手処理どうしの対局で決めています。順位を手で書き換えないでください。対局、判定、記録の処理は[五目並べ](../gomoku/README.md)と共通で、`scripts/levels` にあります。

## 結果（第1回）

従来の「やさしい」がLv.1、「ふつう」がLv.4、「強い」がLv.7です。20件の比較がすべて合格しました。

| レベル | 戦略 | 1つ下との直接対決の得点率 | 直接対決の局数 | 共通の相手への得点率の伸び | 共通の相手との局数 |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | やさしい | | | | |
| 2 | c1-1000 | 95.0% | 30 | +28.4 | 268 |
| 3 | c1-1800 | 77.9% | 52 | +29.8 | 248 |
| 4 | ふつう | 87.5% | 36 | +35.9 | 192 |
| 5 | c1-3200 | 71.3% | 80 | +10.9 | 1,300 |
| 6 | c1-3600 | 65.9% | 126 | +12.0 | 828 |
| 7 | 強い | 77.5% | 60 | +23.0 | 304 |
| 8 | c1-5000 | 83.7% | 46 | +16.4 | 556 |
| 9 | c1-6500 | 100% | 26 | +27.2 | 312 |
| 10 | c1-9000 | 100% | 26 | +44.4 | 180 |

「強い」との直接対決は、Lv.9が28局で得点率98.2%、Lv.10が26局で100%でした。得点率は勝ち1、引き分け0.5で数えます。伸びの単位はポイントで、共通の相手は区間（Lv.1〜4、4〜7、7〜10）ごとに違うため、区間をまたいで比べられません。合格した時点で対局を止めているので、得点率は実力差を大きめに見せることがあります。

参考の総当たりは全45組を10局ずつ行い、どの組も上のレベルが勝ち越しました。実時間で「強い」と8局ずつ対戦した参考記録は、Lv.8が7勝1敗、Lv.9とLv.10が8勝でした。

結果が示すのは、固定した計算量での平均的な強さの順です。個々の対局や端末での勝敗は保証しません。キングとクイーン対キングの終盤では、Lv.8は従来の「強い」と同じくらい詰ませ損ねることがあり、Lv.9も相手が強いと引き分けることがあります。

## 判定の条件

- 隣り合う9組を、8種類の共通の相手に対する成績の差と、直接対決の両方で比べます。Lv.9とLv.10は「強い」とも直接対戦します。計20件の全合格が採用の条件です。
- 共通の相手との比較は4局（上位と下位が同じ相手と先後を交代）、直接対決は2局（先後を交代）を1試行とします。上限はそれぞれ4,000試行、2,000試行です。
- 片側逐次検定を使い、合格線に届いた時点で止めます。共通の相手との比較では、相手を1種類ずつ除いた8通りでも合格線を求めます。
- 第 r 回に割り当てる誤採用の確率は合計 `0.05/2^r` で、20件に等分します。合格線は第1回が800、次の回から2倍ずつ上がります。
- 「ふつう」「強い」は時計の代わりに、`clock.json` に測った確認回数（422回、1,391回）で打ち切ります。ほかの戦略は局面数で打ち切るので、時計を使いません。

## 記録

- `clock.json`: 従来のCPUの計算量を測った端末と結果。
- `results/rounds.json`: 固定した案と回。不採用の案も残します。採用した回には `evidence.json` のハッシュが入ります。
- `results/evidence.json`: 予備対局の得点と、確認対局の度数。共通の相手との比較は「下位の白・黒、上位の白・黒」、直接対決は「上位の白・黒」の得点の組ごとに数えます。
- `results/levels.csv`: レベルごとの集計。
- `results/table.json`: 全45組の総当たり。相性の参考で、判定には使いません。
- `results/clock-games.json`: Lv.8〜10と「強い」が実時間で対戦した参考記録。

## コマンド

リポジトリのルートで、Node.js 22を使います。

```sh
node --experimental-strip-types scripts/chess/league.mjs check
node --experimental-strip-types scripts/chess/league.mjs replay 12
```

`check` は度数から判定を計算し直し、ゲームの順位と台帳、戦略の動作、相手の割り当て、記録のハッシュが採用した内容と一致するか確かめます。違いがあれば終了コードが0以外になります。`replay` は指定した比較（1〜9が共通の相手、10〜18が直接対決、19と20が「強い」との対戦）を対局からやり直します。

順位を作り直す手順は次のとおりです。最後の数値は並列数です。

```sh
node --experimental-strip-types scripts/chess/league.mjs pilot work/chess 24 11 1 easy c1-1000 normal
node --experimental-strip-types scripts/chess/league.mjs freeze work/chess <弱い順に10個のID>
node --experimental-strip-types scripts/chess/league.mjs verify work/chess/round-2.json 11
node --experimental-strip-types scripts/chess/league.mjs publish work/chess/round-2.json
node --experimental-strip-types scripts/chess/league.mjs table 5 11
node --experimental-strip-types scripts/chess/league.mjs clock 4
```

- `status work/chess/round-2.json` で途中経過を表示します。
- 従来のCPUの計算量は、ほかの処理を止めて `node --experimental-strip-types scripts/chess/calibrate.mjs work/chess/clock.json` で測り直せます。`scripts/chess/clock.json` を差し替えると戦い方の条件が変わるため、採用済みの記録は `check` に通らなくなり、新しい回で全件の確認対局が必要です。
- `pilot` の引数は、作業先、相手ごとの試行数、並列数、区間（1〜3）、候補のIDです。
- `freeze` は確認対局の前に回を予約します。同じ案は同じ回のまま、違う案は次の回になります。古い案での確認対局と採用はできません。`rounds.json` は別の環境へ移るときも必ず引き継いでください。
- `verify` は途中で止めても、保存した試行の続きから再開できます。並列数を変えても結果は同じです。
- 公開したIDの意味は変えません。`chessStages.ts` の段、評価、探索を変えて着手が変わる場合は、IDの接頭辞を `c2-` に上げ、`c1-` の動作を残してください。
- 順位から外れた戦略も `chessCatalog.json` に残り、保存した対局と成績では「旧CPU #番号」になります。

## 異常終了したとき

`freeze` や `publish` が強制終了して `results/rounds.lock` が残った場合は、処理が終了していることを確かめてから削除します。`publish` の途中で `results/.publish-*` が残った場合は、先に次の手順で戻します。

1. `.publish-*` にある `.old` のファイルから末尾の `.old` を除き、元の場所へ上書きします。`chessCatalog.json` と `chessOrder.ts` は `lib/cpu/`、ほかは `scripts/chess/results/` です。
2. `.publish-*` と `rounds.lock` を削除し、`publish` を再実行します。
