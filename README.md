# Bluesky Quick Share

閲覧中のページを Bluesky に手軽にシェアする Chrome 拡張機能（Manifest V3）。

<img src="docs/images/popup.png" alt="投稿画面（ポップアップ）。本文にページのタイトルとURLが入り、その下にリンクカードのプレビューが表示されている" width="420">

## 機能

- ツールバーのボタン（`Alt+Shift+B`）から、表示中のページのタイトルとURLを投稿
- 右クリックメニューからシェア（ページ／選択した文章の引用／リンク）
- リンクカード（サムネイル付きプレビュー）の表示と添付。本文のURLを変えると自動で切り替わる
- 300文字カウンター、`⌘/Ctrl + Enter` で投稿

## 開発環境

- Node.js 24.22.1（`.node-version` で nodenv が自動で切り替える）
- TypeScript + Vite 8

```sh
npm install
npm run build   # 型チェックをしてから dist/ にビルドする
npm run dev     # ファイルの変更を監視して再ビルドする
```

## Chrome への読み込み

1. `chrome://extensions` を開き、右上の「デベロッパー モード」をオンにする
2. 「パッケージ化されていない拡張機能を読み込む」で `dist/` フォルダを選ぶ
3. 拡張機能の「詳細 → 拡張機能のオプション」を開き、ハンドル名とアプリパスワードでログインする
4. ツールバーのボタン（またはショートカット `Alt+Shift+B`）でシェア画面を開く

コードを変更したら `npm run build` を実行し、`chrome://extensions` で再読み込みボタンを押してください。

## セキュリティとプライバシー

- ログインには、Bluesky の「設定 → プライバシーとセキュリティ → アプリパスワード」で発行した**アプリパスワード**を使ってください（普段のパスワードは使えないようにしています）。DM へのアクセスは許可しなくて構いません。
- パスワードは保存しません。ログイン後のトークンだけが、このブラウザの `chrome.storage.local` に保存されます（暗号化はされません）。
- アプリパスワードでは、投稿やフォローなどの作成・削除ができます（メールアドレスの変更やアカウント削除はできません）。不要になったら Bluesky の設定からそのアプリパスワードを削除してください。拡張機能のログアウトだけでは無効になりません。
- リンクカードを作るため、本文のURLを Bluesky の `cardyb.bsky.app` に送ります（公式アプリと同じ仕組みです）。
- 通信先は `bsky.social`、`*.host.bsky.network`、`cardyb.bsky.app` だけです。

## 既知の課題

- `npm audit` で `zod`（`@atproto/api` の依存）の警告が出ます（[GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)）。`npm audit fix --force` は `@atproto/api` を古い版に戻してしまうため使わず、`@atproto/api` の更新を待ってください。
- 将来は、権限を「投稿の作成だけ」に絞れる OAuth 認証への切り替えを検討しています。

## 構成

| ファイル | 役割 |
|---|---|
| `public/manifest.json` | 拡張機能の定義 |
| `src/background.ts` | Service Worker。画面からのメッセージを受け取り、Bluesky API を呼ぶ |
| `src/lib/bsky.ts` | ログイン、トークンの保存と復元、投稿（`@atproto/api` のラッパー） |
| `src/lib/draft.ts` | 右クリックメニューから投稿画面へ渡す下書き、引用の切り詰め |
| `src/lib/linkCard.ts` | リンクカードの取得（cardyb.bsky.app）、サムネイル画像の縮小 |
| `src/lib/messages.ts` | 画面と Service Worker の間のメッセージの型 |
| `src/lib/text.ts` | 文字数カウント、本文の初期値、投稿URLへの変換 |
| `src/popup/` | 投稿画面 |
| `src/options/` | 設定画面（ログインとログアウト） |

## ライセンス

MIT
