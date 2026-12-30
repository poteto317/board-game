# #39 実装計画

- [ ] test/tag-match.mjs と test/tag-channel.mjs に、交代時の速度・ダッシュ解除、入力しても30刻み止まること、前の鬼は動けること、31刻み目の再始動、クモの巣が27刻みで先に解けても30刻み止まり31刻み目に動けること、別の人への36刻み目のタッチ解禁、オンラインの予測中の停止を追加する。node --experimental-strip-types --test test/tag-match.mjs test/tag-channel.mjs で旧挙動の失敗を確認する。
- [ ] lib/tag/match.ts の交代時の freeze を hz に変更し、同じテストで緑を確認する。既存の離脱・罠との重複・時間切れのテストも通す。
- [ ] app/tag/useArena.ts に本人の freeze を渡し、app/tag/Arena.tsx の状態文を更新。残り時間が長い方の足止め・罠の表示、解除後に移動可能だがタッチはできない期間を区別する。表示用の純粋関数とテストを app/tag/status.ts と test/tag-status.mjs に分け、重複・解禁の境界を検証する。
- [ ] app/tag/Tag.tsx のガイド、README.md の秒数と単体版ファイル名、android/AndroidManifest.xml の版番号を1.31.1 (36)に更新する。
- [ ] test/tag-browser.mjs に再戦時の足止め表示の検証を追加し、node scripts/shell.mjs と node scripts/standalone.mjs の後、node --experimental-strip-types test/tag-browser.mjs outputs/board-game-1-31-1.html をChromeとWebKit（引数 webkit）で実行する。

- [ ] 配布用シェルを node scripts/shell.mjs で再生成し、型検査と回帰テストを実施する。
