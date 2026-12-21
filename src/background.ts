import { getStatus, login, logout, post } from './lib/bsky';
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
    case 'POST_SHARE':
      return post(req.text);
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
