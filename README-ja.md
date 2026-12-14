# 証明書ビューア (Certificate Viewer)

[English](README.md)

表示中のページの証明書チェーンを、Firefox の証明書ビューアのような一覧性で確認できる Chrome 拡張機能です。チェーンはルート CA を頂点とした階層ツリーで表示します。

## 使い方

1. ビルドする

   ```bash
   npm install
   npm run build
   ```

2. `chrome://extensions` を開き、「デベロッパー モード」を有効にして「パッケージ化されていない拡張機能を読み込む」から `dist/` を選ぶ
3. 証明書を確認したい https ページでツールバーの拡張機能アイコンをクリックすると、新しいタブにビューアが開く

クリック直後に数秒間「…がこのブラウザのデバッグを開始しました」というバナーが出ます。これは証明書の取得に `chrome.debugger` を使っているためで、取得が終わるとすぐにデタッチします。

## 仕組み

Chrome には Firefox の `webRequest.getSecurityInfo` に相当する拡張 API がないため、DevTools Protocol の `Network.getCertificate` を使います。このコマンドは `Network.enable` 以降に記録されたレスポンスからしか証明書を返さないので、次の手順で取得しています ([src/lib/capture.ts](src/lib/capture.ts))。

1. タブにデバッガをアタッチして `Network.enable`
2. ページ自身の URL へ `HEAD` リクエストを 1 回発行させる (ページの再読み込みはしない)
3. `Network.getCertificate` で Chrome が検証したチェーン (DER) を読み、デタッチ

取得した DER は拡張機能内の自前パーサー ([src/lib/x509.ts](src/lib/x509.ts)) で解析します。外部への通信は行いません。

## 制限

- `chrome://` や Chrome ウェブストアなど、拡張機能がデバッグできないページでは使えません
- 証明書エラーでブロックされているページ (警告画面) の証明書は取得できません
- Chrome がトラストアンカーをチェーンに含めない場合があり、その場合は最上位に「チェーンに含まれていません」として発行者名だけを表示します

## 開発

```bash
npm run dev
```

`http://localhost:5173/viewer.html` でビューアをサンプルデータ付きで開けます。`?lang=en` / `?lang=ja` で言語を、`?sample=ec|no-root|not-https|attach-failed|no-certificate|broken` で表示パターンを切り替えられます。

```bash
npm run check
```

lint (Biome)、型チェック、カバレッジ付きテスト (Vitest)、ビルドをまとめて実行します。CI でも同じチェックが走ります。ブランチ・コミットメッセージの規約 (Conventional Commits) と各コマンドの詳細は [CONTRIBUTING.md](CONTRIBUTING.md) を参照してください。

`scripts/capture-check.mjs` は、取得ロジックを実際の Chrome に対して確認するための手動チェックです (使い方はファイル先頭のコメント参照)。

## 構成

| パス                                | 内容                                                              |
| ----------------------------------- | ----------------------------------------------------------------- |
| `src/background.ts`                 | アイコンクリック時に証明書を取得してビューアを開く service worker |
| `src/lib/capture.ts`                | DevTools Protocol での証明書チェーン取得                          |
| `src/lib/der.ts`, `src/lib/x509.ts` | ASN.1 DER / X.509 パーサー                                        |
| `src/viewer/`                       | ビューア画面 (React + React Aria Components + Tailwind CSS)       |
| `src/i18n.ts`                       | 日本語 / 英語の UI 文言                                           |
| `public/`                           | `manifest.json`、ロケール、アイコン                               |
