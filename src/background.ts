import { getStatus, login, logout, post } from './lib/bsky';
import { saveDraft, type Draft } from './lib/draft';
import { fetchLinkCard } from './lib/linkCard';
import type { Request, Response } from './lib/messages';

// 画面からのリクエストを受け取り、Bluesky API の処理に振り分ける
async function handle(req: Request): Promise<unknown> {
  switch (req.type) {
    case 'GET_SESSION_STATUS':
      return getStatus();
    case 'LOGIN':
      return login(req.service, req.identifier, req.password);
    case 'LOGOUT':
      return logout();
    case 'FETCH_LINK_CARD':
      return fetchLinkCard(req.url);
    case 'POST_SHARE':
      return post(req.text, req.card);
  }
}

chrome.runtime.onMessage.addListener((req: Request, sender, sendResponse) => {
  // 自分の拡張機能の画面以外からのメッセージは受け付けない
  if (sender.id !== chrome.runtime.id) return false;

  handle(req)
    .then((data) => sendResponse({ ok: true, data } satisfies Response<unknown>))
    .catch((e: unknown) =>
      sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) } satisfies Response<unknown>),
    );
  // 非同期で sendResponse を呼ぶため true を返してチャネルを開いたままにする
  return true;
});

// ---- 右クリックメニュー ----

const MENU = {
  page: 'share-page',
  selection: 'share-selection',
  link: 'share-link',
} as const;

// Service Worker は停止と起動を繰り返すため、メニューの登録はインストール・更新時に1回だけ行う
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU.page, title: 'このページをBlueskyでシェア', contexts: ['page'] });
    // %s は選択中の文字列に置き換わる
    chrome.contextMenus.create({ id: MENU.selection, title: '「%s」を引用してBlueskyでシェア', contexts: ['selection'] });
    chrome.contextMenus.create({ id: MENU.link, title: 'このリンクをBlueskyでシェア', contexts: ['link'] });
  });
});

function toDraft(info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab): Draft | null {
  const base = { createdAt: Date.now() };
  switch (info.menuItemId) {
    case MENU.page:
      return tab?.url ? { ...base, source: 'page', url: tab.url, title: tab.title ?? '' } : null;
    case MENU.selection:
      return tab?.url
        ? { ...base, source: 'selection', url: tab.url, title: tab.title ?? '', quote: info.selectionText }
        : null;
    case MENU.link:
      // リンク先のタイトルは分からないため、URLだけを入れる（v0.3 のリンクカード取得で補う予定）
      return info.linkUrl ? { ...base, source: 'link', url: info.linkUrl, title: '' } : null;
    default:
      return null;
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const draft = toDraft(info, tab);
  if (!draft) return;
  await saveDraft(draft);

  try {
    // ツールバーボタンを押したときと同じポップアップを開く
    // 前提：Chrome 127 以降で、ユーザー操作をきっかけにした場合に使える
    await chrome.action.openPopup();
  } catch {
    // 開けない場合（ウィンドウが非アクティブなど）は、小さいウィンドウで代わりに開く
    await chrome.windows.create({
      url: chrome.runtime.getURL('popup/popup.html?window=1'),
      type: 'popup',
      width: 460,
      height: 400,
    });
  }
});
