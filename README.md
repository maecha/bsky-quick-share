# Bluesky Quick Share

閲覧中のページを Bluesky に手軽にシェアする Chrome 拡張機能（Manifest V3）。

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
