# 盤日和

2人用のボードゲームです。Web、ホーム画面に追加したWebアプリ、Androidアプリで共通の対戦部屋を利用できます。アカウントは必要ありません。

## 遊び方

- オセロ、チェス、五目並べから選びます。先手はオセロと五目並べが黒、チェスが白です。
- 「部屋をつくる」を押し、6桁の番号、QRコード、招待リンクのいずれかを相手に渡します。ゲストはブラウザで参加できます。番号を知っている人が入れるため、対戦相手だけに伝えてください。
- 同じアプリやブラウザから、最後の部屋に戻れます。最後に対戦の状態を変更してから24時間で部屋は無効になり、期限が過ぎたデータは次の部屋作成時に消去されます。
- 「1台で遊ぶ」は端末を交互に操作します。オフラインでも利用できます。Webアプリはオンラインでの初回読み込みが必要です。
- チェスの昇格先は4種類です。同一局面3回と50手ルールは自動で引き分けとします。五目並べは禁じ手なし、5個以上をつないだ側が勝ちです。

## 開発

Node.js 22.13以降のx64環境を使用します。Windows on ARMではローカルのCloudflare環境に対応するx64版Node.jsを使います。

1. npm ci で依存関係を導入します。
2. node scripts/shell.mjs でAndroidとオフライン用の画面とライセンス表示を生成します。画面、ルール、CSS、画像を編集したときは必ず再生成します。
3. npm run build でWeb版を生成します。
4. 初回のローカル検証で npx wrangler d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_fuzzy_shiva.sql を実行してデータベースを準備します。
5. npm run start -- --port 8820 で起動します。Windowsで再ビルドする際は先にローカルサーバーを停止します。

## 確認方法

- node --experimental-strip-types --test test/games.mjs で3ゲームのルールを検証します。
- npx tsc --noEmit で型を検証します。
- ローカルサーバーを起動し、node test/rooms.mjs と node test/online.mjs を実行します。対戦・競合・ブラウザの再読み込み・オフラインを確認します。
- node test/layout.mjs http://127.0.0.1:8820/ で表示を確認します。ブラウザテストはChromeを利用し、作業用の画像は work/ に出力します。
- 盤の画像は go run art/covers.go 1220 42 の後に node scripts/art.mjs を実行して再生成できます。事前に work/ を作成してください。

## Android

JDK 21、Android SDK Platform 35、Build Tools 36.0.0、PowerShell 7を使用します。ANDROID_HOMEを設定し、画面生成後に android/build.ps1 を実行します。署名を検証したAPKは outputs/Banbiyori.apk に出力します。アプリIDは jp.banbiyori.game です。

更新時は同じ署名鍵が必要です。work/android-signing/ の鍵とWindowsユーザーに紐づく保護済みパスワードを保持してください。公開リポジトリ、配布ファイルには含めません。サイトのドメインを変えるときは MainActivity.java の SITE も変更します。

## 構成

盤面の判定は lib/game.ts、対戦の更新処理は lib/rooms.ts にあります。オンラインではサーバーが手番と合法手、盤面のバージョンを確認します。端末に保存した対戦用のランダムな識別子は招待URLに含めません。サーバーは照合用のハッシュを保持します。ライブラリのライセンスはアプリのヘルプから確認できます。

