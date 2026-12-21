import type { LinkCard } from './linkCard';

// 画面（ポップアップ・設定画面）と Service Worker の間でやり取りするメッセージの型
// 前提：認証情報やトークンは Service Worker だけが扱い、画面側には結果だけを返す

export type Request =
  | { type: 'GET_SESSION_STATUS' }
  | { type: 'LOGIN'; service: string; identifier: string; password: string }
  | { type: 'LOGOUT' }
  | { type: 'FETCH_LINK_CARD'; url: string }
  | { type: 'POST_SHARE'; text: string; card?: LinkCard };

export type SessionStatus =
  | { loggedIn: false; service: string }
  | { loggedIn: true; service: string; handle: string; did: string };

export type PostResult = { uri: string; webUrl: string };

// 各リクエストに対応するレスポンスの中身
export type ResponseData<T extends Request['type']> = T extends 'GET_SESSION_STATUS'
  ? SessionStatus
  : T extends 'LOGIN'
    ? SessionStatus
    : T extends 'LOGOUT'
      ? SessionStatus
      : T extends 'FETCH_LINK_CARD'
        ? LinkCard | null
        : T extends 'POST_SHARE'
          ? PostResult
          : never;

export type Response<T> = { ok: true; data: T } | { ok: false; error: string };

// 型付きでメッセージを送り、失敗時は例外にする
export async function send<R extends Request>(req: R): Promise<ResponseData<R['type']>> {
  const res: Response<ResponseData<R['type']>> | undefined = await chrome.runtime.sendMessage(req);
  if (!res) throw new Error('拡張機能のバックグラウンドから応答がありませんでした');
  if (!res.ok) throw new Error(res.error);
  return res.data;
}
