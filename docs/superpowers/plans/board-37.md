# #37 実装計画

- [ ] test/push-worker.mjs と既存ブラウザ試験の期待名を変更し、タイトル・インストール情報を照合するテストを追加する。node --experimental-strip-types --test test/push-worker.mjs test/reversi-name.mjs で旧版の失敗を確認する。
- [ ] lib/game.ts とガイド、文書の説明、通知テンプレートとマニフェストの表示名を変更し、内部キー reversi と既存データを保つ。通知試験が生成物を読むため、対応するテストと生成物を同じコミットに含める。README は別に更新する。
- [ ] node scripts/shell.mjs で配布用シェルを再生成してから同じテストを再実行し、通常表記とUnicodeエスケープの旧名が配布物にないことを確認する。ブラウザでホームから対戦方法を開く。

- [ ] 型検査と回帰テストを実施する。
