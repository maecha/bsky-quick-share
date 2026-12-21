import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const r = (p: string) => resolve(import.meta.dirname, p);

// 拡張機能は「ポップアップ」「設定画面」「Service Worker」の3つを入口（entry）としてビルドする
// 前提：manifest.json は public/ に置き、そのまま dist/ へコピーされる
export default defineConfig({
  root: 'src',
  publicDir: r('public'),
  build: {
    outDir: r('dist'),
    emptyOutDir: true,
    // MV3 のCSPではインラインスクリプトが禁止されるため、modulepreload のポリフィルを無効にする
    modulePreload: { polyfill: false },
    // background.js は @atproto/api の Lexicon 定義を含み約900KBになる（ローカル読み込みなので許容する）
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: {
        popup: r('src/popup/popup.html'),
        options: r('src/options/options.html'),
        background: r('src/background.ts'),
      },
      output: {
        // manifest.json から参照するため、Service Worker だけはファイル名を固定する
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});
