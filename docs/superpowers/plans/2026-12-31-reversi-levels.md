# リバーシCPUの100段階化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 既存の3種類を残し、実測で有意差を確認した100段階を選べるようにする。

**Architecture:** ゲームと実験で共通の着手関数を呼び、実験の証拠から順位表だけをアプリ用に生成する。ゲームの保存は既存の区分と安定した戦略IDを持ち、表示時に現在のレベルへ変換する。

**Tech Stack:** TypeScript、React、Node.js 22.13以上の組み込みテストと worker_threads、Playwright。

**Spec:** [設計書](../specs/2026-12-31-reversi-levels-design.md)

## Global Constraints

リバーシのみ。旧3種類は easy、normal、hard の順。既存ユーザーの識別子を維持し、検証完了前の候補は配布しない。L-455 は安定ID、L-047・541・672 は不正値と端の検査、L-1020・8505 は乱数の注入と試行間の分離に適用する。テストを先に失敗させ、通した後、レビューを経て各タスクの実装とテストを責務ごとにまとめてコミットする。

## Review Focus

- 合法手なし、連続手番、空きマスの残る終局は本体の処理と一致する。
- 乱数を多く消費する深い探索でも隣の試行に持ち越さない。
- 先後を別標本にした集計、一部だけの勝ち越し、順序の変更で古い証拠を採用しない。
- 順位を変えても前回設定、中断対局、成績、練習で同じ相手を参照する。
- スマホで1と100を選べ、Workerが無効でもそのCPUが指す。

### Task 1: 着手と対局

- [x] `test/reversi-policy.mjs` に初期盤面から終局までを本体の legal、play と突き合わせるテストを追加し、未実装での失敗を確認する。強制手、パス、両者パス、候補の乱数固定時の着手と説明、従来の3種類を含める。
- [x] `lib/cpu/reversiPolicy.ts` に盤面と方針を実装する。共有の選択関数は手番・パラメータ・乱数関数で合法手と Decision の根拠を返す。初心者の着手と位置・角・相手の可動性を評価する手を選ぶ割合を各手で変える。既存の `lib/cpu/reversi.ts` の評価と解説用の読みは維持する。より上位の候補では2手・3手読みを選ぶ頻度も変える。
- [x] `scripts/reversi/match.mjs` に初期局面からの両色対局を追加する。`lib/cpu/search.ts` にテスト用時計を注入できるようにし、既存の探索を計測・再現する。試行・色・手数で乱数系列を分離する。固定入力での再現と条件共有、異なる試行への非干渉に加え、隣の試行と乱数の使用区間が重ならないことをテストする。
- [x] `node --experimental-strip-types --test test/reversi-policy.mjs test/cpu.mjs test/coach-cpu.mjs` を通す。

### Task 2: 順位と検証

- [x] `test/reversi-rating.mjs` で3種類の間への挿入、再順位付け、同点・逆転・相性、係数ごとの積、重複・未検証・easy より下への挿入の拒否、再検定ごとの有意水準半減、異なる条件の旧証拠の拒否、1相手しか改善しない場合と特定の相手を除くと有意でなくなる場合の拒否を先にテストする。
- [x] `scripts/reversi/rating.mjs` で予備成績を得点順に並べる。先後2局ずつを1標本にして相手別勝敗と得点差の度数を保存し、設計書の片側検定を行う。採用時は判定を再計算し、実験条件・99組・100種類と既存3種の順序と先頭の easy を検証する。
- [x] `scripts/reversi/league.mjs` で探索量の計測、予備選抜、固定条件での追加対局、証拠の再検算と順位表生成を分ける。並列数に依存しない乱数と集計、未合格の書き出し拒否をテストする。
- [x] normal・hard の実時計での参考対局結果と計測した探索量を保存する。この予算と共通相手で予備対局を行って100種類の順序を固定する。独立した確認系列で99境界を検証し、合格するまで同条件で累積する。必要なら不合格候補を調整し、影響する境界は次の有意水準と別系列で検証し直す。
- [x] `scripts/reversi/` に実験条件・成績・停止時の証拠と再現手順を残す。`lib/cpu/reversiOrder.ts` を生成し、`node --experimental-strip-types --test test/reversi-rating.mjs` で配布順との一致と改変時の拒否を確認する。

### Task 3: ゲームと保存

- [x] `test/reversi-levels.mjs` に番号とIDの往復、並べ替え、他ゲーム・未知IDの拒否、前回設定と保存・再開・記録の往復、Workerと代替経路での戦略指定を追加し、失敗を確認する。
- [x] `lib/cpu/level.ts` と `lib/cpu/reversiLevels.ts` で従来の Level と追加戦略IDを扱う。表示順位とIDを相互変換し、古い設定・記録も引き続き読めるようにする。`lib/player/{localGames,suspended,records}.ts`、`lib/results.ts` の読込・書込・集計をそろえる。
- [x] `app/cpuTurn.ts` と `lib/cpu/{worker,engine}.ts` の両実行経路で同じ戦略を選ぶ。再戦・取戻し・解説でも同一の相手を保つ。
- [x] `node --experimental-strip-types --test test/reversi-levels.mjs test/results.mjs test/players.mjs test/coach-session.mjs` を通す。

### Task 4: 選択・表示・仕上げ

- [x] `test/reversi-levels-browser.mjs` でスマホ幅の下限・上限・ショートカット・通常の開始・再開・再戦・成績・Worker無効の操作、解説付き練習での選択と再開、棋譜からの局面練習とその再開・強さ変更時のID継承を先に固定する。
- [x] `app/ReversiLevelPicker.tsx` と `app/solo.css` にレベル表示、スライダー、増減と旧3ボタンを用意する。`app/{Solo,Practice,BoardApp,Analysis,Replay,Match,Results,DrillPlay}.tsx` と関連の表示で選択・引継ぎ・現在の番号・成績を統一する。
- [x] 画面テストで幅の狭い端末とPCを検証し、公開用シェルと単体版を再生成する。型検査、lint、通常と限定版の自動テスト、ビルド、公開版からの限定ゲーム除外を確認し、READMEに操作と実測結果を記載する。

## 実装と検証の後に行うこと

レビュー、責務別のコミット、PRとカードの相互リンク、マージ、Done照合、知見整理、公開サイトへの反映を順に確認する。
