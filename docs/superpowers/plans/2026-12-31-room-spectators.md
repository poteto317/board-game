# 観戦モード実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** [#50](https://scrum-board-ajs5phscdq-an.a.run.app/items/50?project=25) の部屋単位の許可、対戦中の全対戦相手の同意、14種の読み取り専用観戦を実装する。

**Architecture:** [設計書](../specs/2026-12-31-room-spectators-design.md) に従う。対戦と独立した nullable な rooms.audience と rooms.audience_key に許可と閲覧キーを保管し、同じ行の部屋と対戦の現在値を条件に更新する。プレイヤーの設定確認と観戦用データを別操作に分ける。プレイヤーの部屋復帰処理から観戦を分離する。

**Tech Stack:** TypeScript、React、D1 / Drizzle、node:test、Playwright（既存の SQLite fixture）。

## Task 1: 許可と合意の記録

- [x] `test/spectator-policy.mjs` で `storage()` と `roomApi` を使う。作成・参加直後にそれぞれの権限を確認し、最初は未実装で失敗することを確認する。コマンドは `node --experimental-strip-types --test test/spectator-policy.mjs`。
- [x] `db/schema.ts` に `audience: text('audience')` と `audienceKey: text('audience_key')`、一意インデックスを加え `npm run db:generate -- --name room_audience` で drizzle に既存のデータを変更しないマイグレーションとメタデータを作る。既存行は NULL でOFF。ゲーム保存の SQL は変更しない。盤上5種の新規部屋にも再利用されない watchId を付け、既存の table と同じくプレイヤーに返す。旧部屋は初回の設定に部屋の期限・更新番号を照合し、許可列で以後の識別子を固定する。
- [x] `lib/roomHttp.ts` の Row と Command に追加項目を定義し、`lib/rooms.ts` で本人確認後、ゲーム操作の前に `op: 'audience'` を振り分ける。非公開タイトルや未対応の状態は対象外。`lib/spectate/policy.ts` は席と開始判定、`lib/spectate/access.ts` は認可と条件付き保存を担う。識別子・席・世代をクライアント申告で決めない。
- [x] 設定照会は `{op:'audience', code, table}` をプレイヤー資格で送る。スピード・鬼ごっこの変更は現在の座席の generation も照合する。応答は `{host, phase, started, room, round, stamp, approved, total, answered, access?}`。access はONの作成者だけに載せる。変更時は照会結果の room、round、stamp と `decision: 'enable'|'disable'|'allow'|'decline'` を追加する。開始判定は毎回最新行から計算する。
- [x] 初期OFFから作成者だけが開始前に直接ON、開始後は人間の相手がいれば pending、ゼロなら即ON。途中の賛成は席の集合に追加し全員でON、1人の拒否で declined。投票済みの二重票は拒否。取消・OFF・再申請・拒否で stamp を更新、確定後は同じ申請の取消を受け付け、ONのたびに新しい access を発行。同じ部屋のONは再戦で保持し、別 round の未決は無効。再戦の先後交代で権限不変。
- [x] `UPDATE rooms SET audience=?, audience_key=? WHERE code=? AND host=? AND revision=? AND expires>? AND audience IS ? ... RETURNING *` に部屋の一致条件を加える。競合は同じ部屋を再取得し本人と申請を再判定する。対戦の revision と期限を変更しない。更新競合時の再試行に上限を置く。
- [x] 非参加者、相手によるON、作成者の自己同意、同時投票、拒否後の再申請、申請取消、古い返事、開始とONの競合、CPU混在、相手ゼロ、投了・離脱後も未回答の着席者を同意対象に含めること、再戦、番号再利用、会員とゲスト、旧行でのテストを通す。L-8062 に従い正しい番号・資格で役割だけ違う要求も作る。

## Task 2: 観戦専用の読み取り

- [x] `test/spectator-watch.mjs` に `{op:'watch',access}` での待機・入場・拒否と全種の開始後の検証を追加し失敗を確認する。テストコマンドは `node --experimental-strip-types --test test/spectator-*.mjs`。
- [x] `lib/rooms.ts` で長さとJSONを検証した直後に、座席なしの watch を分岐する。全種でキーを必須とし、番号だけでは受け付けない。一意索引でキーから部屋を取得し、毎回有効なONと期限を照合する。非公開、期限切れ、存在しない部屋、申請中、拒否、OFFは同じ404。成功は `{round, view}` のみ、no-store。キーはプレイヤー資格に使えない。
- [x] `lib/spectate/view.ts` とゲーム別の射影で待機・盤上・カード・スポーツ・リアルタイムの公開情報だけを組み立てる。L-8500 に従い保存行やプレイヤー応答は一括で返さない。神経衰弱は view、スピードは match 生成時から同意必須とし、開始後のみ visible（開始前の投了やカウントダウンでは配札を返さず実APIで検証）、麻雀は捨て牌と公開情報、ポーカーと大富豪は公開札・点数や枚数に限定。鬼ごっこは読み出したコピーを描画時刻まで進めて位置を返す。ホッケーの乱数や未処理入力は除く。
- [x] 全種で公開した値の内容、禁止フィールド・識別子の不在、ON前後と失効時の応答、満席・観戦中・退出後で部屋行が観戦により変わらないことを実APIで検証する。旧キーの再利用と全ての部屋への番号だけのアクセスを拒否する。

## Task 3: 作成者の設定と対戦相手の回答

- [x] `test/spectator-browser.mjs` に `test/speed-browser-tools.mjs` の複数端末を使ったUIテストを追加し、Chrome で失敗を確認する。実行は `node --experimental-strip-types test/spectator-browser.mjs`。
- [x] `app/roomClient.ts` の本人確認付き送信を共用し `app/spectate/Controls.tsx` と関連フックで現在の部屋の設定を直列に照会する。ゲームごとに異なる更新と終了時の停止に依存しない。非表示時に止め、復帰時に更新する。失敗時は申請の可否を推測せず再照会する。閉じるだけでは同意しない。L-571 に従い部屋切替・再マウント・応答の逆転で古いボタンや結果を残さない。
- [x] `app/BoardApp.tsx` の待合室と通常のヘッダー、`app/{memory,billiards,bowling,tag}/Arena.tsx`、`app/tag/Waiting.tsx`、`app/speed/Online.tsx`、`app/hockey/OnlineArena.tsx` 内の全画面表示に同じ観戦ボタンを配置する。対戦中の確認、進捗、拒否、ON/OFF、リンクのコピーと手動コピーを提供する。既存 Modal を使い、説明を同意・拒否のすぐそばに配置する（L-688）。設定を開いたままでもゲーム操作と衝突しないようにする。
- [x] 複数端末で事前ON、申請時の表示、拒否・再申請・同意・取消のテストを通す。非作成者にON操作を出さない。全画面中と待合室の切替、スピード・鬼ごっこ等の前面に出る結果ダイアログ内でも申請・回答・OFFを操作できることを検証する。

## Task 4: 観戦入口と盤面

- [x] `app/spectate/link.ts` と `app/BoardApp.tsx` で観戦専用リンク `#watch=キー` を、参加、招待の復帰、記録処理とは別経路にする。URL のキーを API の本文だけに渡し、無効な観戦リンクを対戦参加に変換しない。ホームで観戦状態を破棄し、保存中の席や成績を保持する。
- [x] `app/spectate/Spectator.tsx` と観戦フックで no-store の watch を直列に送り、リンクのキーを固定。タイムアウトと非表示で盤面を消し、復帰時に権限を再確認する。失効で更新終了、通信障害では同じキーで再試行。退出や部屋切替で進行中の要求とタイマーを破棄する。結果表示中も更新を続ける（L-571）。
- [x] `app/spectate/` 配下でゲーム別に表示を分ける。盤上は ReviewBoard の Board、カードと麻雀は既存の札・牌の絵、台とレーンは既存の描画と投球再生、リアルタイムは既存の描画関数を使う。操作系・対戦の保存処理はマウントしない。`app/globals.css` で専用CSSを読み、狭い画面でも退出と情報を読めるようにする。
- [x] ブラウザーで満席でも観戦でき、公開盤が進み、結果画面から再戦に追従し、結果画面でもOFFで消え、旧リンクでは再開できないことを確認する。全種の表示、情報の伏せ方、保存済みの席・成績の維持、通信断、遅延応答、招待リンク、オフラインの非表示、Chrome と WebKit での幅320/390/768/1280pxとレイアウト境界の横溢れ、操作位置とフォーカスを検証する（L-759）。

## Task 5: 回帰・配布版

- [x] `node node_modules/typescript/bin/tsc --noEmit`、`npm run lint`、公開用 node:test 一式、従来の非公開テストの独立実行、観戦ブラウザー検証（末尾に webkit も指定）を通す。テストでの失敗は再現条件を特定して修正する。
- [x] README に設定手順、初期OFF、同意範囲、公開情報、観戦方法と終了条件、移行手順を記述する。公開用の `node scripts/shell.mjs`、`node scripts/standalone.mjs`、`pwsh -NoProfile -File android/build.ps1`、`npm run build`、`node scripts/check-public-uno.mjs dist public/offline.html public/sw.js` と APK 内 HTML の照合を通す。生成物の公開対象を維持し、ビルド済みのWorkerと一時D1で既存の部屋の移行を検証する。
- [x] `git diff --check` を実行し、変更対象と生成物の差分を点検する。

## レビューと公開

機能フローのレビューを行い、責務別にテストを添えてコミットする。ユーザーの指定に従い、マージ後に「盤びより」の既存サイトへ反映し、リンクの動作と配信対象を検証する。完了の記録はスクラム #50 に残す。
