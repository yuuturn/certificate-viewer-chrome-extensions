# コントリビューションガイド

## セットアップ

Node.js 24 (`.nvmrc`) と [pre-commit](https://pre-commit.com/#install) 4 以降を用意します。

```bash
npm ci
pre-commit install
```

以前の Husky 設定から移行する場合は、`git config --local --get core.hooksPath` が `.husky/_` を返すときだけ `git config --local --unset core.hooksPath` を実行してから、フックをインストールしてください。

## ブランチと PR の流れ

`main` への直接コミット・push はしません。必ずブランチを作り、PR 経由で **squash マージ** します。

1. `main` から `<type>/<kebab-case>` 形式のブランチを作る

   ```bash
   git switch -c feat/pem-export
   ```

2. コミットして push し、PR を作る
3. CI (`ci.yml`) と PR チェック (`pr-checks.yml`) が通ったら squash マージする。個人開発のため、承認レビューは必須ではありません

squash マージでは **PR タイトルがそのまま `main` のコミットメッセージになる** ため、PR タイトルも下記の Conventional Commits 形式にします。

## コミットメッセージ

[Conventional Commits 1.0.0](https://www.conventionalcommits.org/ja/v1.0.0/) に従います。

```text
<type>(<scope>)?: <summary>

<本文 (任意)>

<フッター (任意)>
```

| type       | 用途                                          |
| ---------- | --------------------------------------------- |
| `feat`     | 機能の追加                                    |
| `fix`      | バグ修正                                      |
| `docs`     | ドキュメントのみの変更                        |
| `style`    | 動作に影響しない整形 (空白、フォーマットなど) |
| `refactor` | 機能追加でもバグ修正でもないコード変更        |
| `perf`     | パフォーマンス改善                            |
| `test`     | テストの追加・修正                            |
| `build`    | ビルドや依存関係の変更                        |
| `ci`       | CI 設定の変更                                 |
| `chore`    | 上記に当てはまらない雑務                      |
| `revert`   | コミットの取り消し                            |

- `scope` は任意です (例: `fix(x509): ...`、`feat(viewer): ...`)
- 破壊的変更は type の後ろに `!` を付けるか、フッターに `BREAKING CHANGE: <説明>` を書きます
- `Co-Authored-By:` などのトレーラーは本文の末尾に置き、1 行目の形式は崩しません

例:

```text
feat(viewer): add PEM download button
fix(x509): decode BMPString subject names
docs: 証明書エラー時の制限を追記
feat!: drop support for Chrome 122
```

ブランチ名の type も同じ一覧から選びます (`feat/pem-export`、`fix/sct-timestamp` など)。

## 自動チェック

### ローカル (Git フック)

| フック       | 内容                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `pre-commit` | ブランチ名の確認と、CI と同じ lint / 整形チェック、型チェック、カバレッジ付きテスト、ビルドを実行 |
| `commit-msg` | [commitlint](https://commitlint.js.org/) でコミットメッセージを検証                               |
| `pre-push`   | ブランチ名の確認                                                                                  |

チェックはファイルを自動修正しません。手動で一括実行するには `pre-commit run --all-files`、lint や整形を修正するには `npm run lint:fix` を使ってください。`main` への直接 push は GitHub 側で制限します。

### GitHub Actions

| ワークフロー    | タイミング           | 内容                                                          |
| --------------- | -------------------- | ------------------------------------------------------------- |
| `ci.yml`        | PR、`main` への push | lint / 整形チェック、型チェック、カバレッジ付きテスト、ビルド |
| `pr-checks.yml` | PR の作成・編集時    | PR タイトル (Conventional Commits) とブランチ名の検証         |

CI の成果物として、ビルド済みの拡張機能 (`extension`) とカバレッジレポート (`coverage`) をダウンロードできます。

## コマンド

| コマンド                | 内容                                                          |
| ----------------------- | ------------------------------------------------------------- |
| `npm run dev`           | ビューアをサンプルデータ付きで開発サーバーに表示              |
| `npm run build`         | `dist/` に拡張機能をビルド                                    |
| `npm run lint`          | [Biome](https://biomejs.dev/) で lint と整形をチェック        |
| `npm run lint:fix`      | 自動修正できるものを修正                                      |
| `npm run format`        | 整形のみ適用                                                  |
| `npm run typecheck`     | TypeScript の型チェック                                       |
| `npm test`              | [Vitest](https://vitest.dev/) でテストを実行                  |
| `npm run test:watch`    | テストをウォッチモードで実行                                  |
| `npm run test:coverage` | カバレッジを計測 (`coverage/index.html` にレポート)           |
| `npm run check`         | CI と同じ一連のチェック (lint、型、カバレッジ、ビルド) を実行 |

## テストとカバレッジ

テストは対象ファイルの隣に `*.test.ts` として置きます。カバレッジは `src/lib/` (証明書のパースと取得ロジック) にしきい値を設定しており、下回ると `npm run test:coverage` が失敗します。しきい値は `vite.config.ts` にあります。

React の画面 (`src/viewer/*.tsx`) と service worker (`src/background.ts`) には、まだ自動テストがありません。変更したときは `npm run dev` と実際の Chrome で動作を確認してください。
