# #38 実装計画

- [ ] test/daifugo-effects.mjs に、複数の8・4切り・通常パス・無効・返し待ちと4止め/7カウンター・次手への切替・他席の公開情報を検証するケースを追加。node --experimental-strip-types --test test/daifugo-effects.mjs で失敗を確認する。
- [ ] lib/daifugo/model.ts の Note に任意の場流し情報（効果・元の親・公開済みの場札）を追加。lib/daifugo/turns.ts の clear で原因ルールがあるときだけ渡す。最新ログの読み出しを共通化し同じテストで成功を確認する。
- [ ] app/daifugo/Table.tsx と table.css で、空の場と交代画面に流れた札、効果と親を表示。回収待ちは次の親を断定しない。既存の直近の手には元の手の札と場流しの説明を残す。useDaifugo.ts のCPU待機は最新が場流しなら720msを優先する。
- [ ] node scripts/shell.mjs と単体HTMLの生成後、Chrome・WebKitの狭い画面で実際の8切り、札と効果、次の手で消えることを検証する。

- [ ] lib/daifugo/view.ts の公開ログから旧形式と次の手まで進んだ履歴を検証し、直近の手での表示、交代画面に手札がないこともブラウザで確認する。CPU間隔は専用の計算関数をテストし通常720ms、早送りの場流し直後720msから次手120msへの復帰を確かめる。
- [ ] 配布用シェルを node scripts/shell.mjs で再生成し、型検査と回帰テストを実施する。
