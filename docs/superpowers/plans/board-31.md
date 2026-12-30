# #31 実装計画

- [ ] test/tutorial.mjs に対象2問の章・見出し・説明・設問の先読み防止と judge の正誤、成功時の理由を検査するテストを追加。node --experimental-strip-types --test test/tutorial.mjs で修正前の失敗を確認する。
- [ ] lib/tutorial/chess.ts で章名を「勝負の決まり方」にし、2問の見出しと戦力不足の解説を変更。IDと選択肢の順番は維持し、同テストを通す。教材とテストをまとめ、配布物は別コミットにする。

- [ ] 配布用シェルを node scripts/shell.mjs で再生成し、型検査と回帰テストを実施する。
- [ ] 対象の2問のID、pos全体、choicesの文言と順序を修正前後でJSON比較する。
