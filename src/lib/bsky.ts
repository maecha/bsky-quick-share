import { AtpAgent, RichText, type AtpSessionData } from '@atproto/api';
import type { PostResult, SessionStatus } from './messages';
import { DEFAULT_SERVICE } from './constants';
import { prepareThumb, type LinkCard } from './linkCard';
import { countGraphemes, MAX_GRAPHEMES, toWebUrl } from './text';

type Stored = { service?: string; session?: AtpSessionData };

// Service Worker は停止と起動を繰り返すため、agent はメモリに置きつつ、無ければ保存済みセッションから作り直す
let cachedAgent: AtpAgent | null = null;

function createAgent(service: string): AtpAgent {
  return new AtpAgent({
    service,
    // トークンが発行・更新・失効したときに呼ばれる。ログイン用パスワードは保存せず、トークンだけを保存する
    persistSession: async (evt, session) => {
      if (evt === 'expired' || evt === 'create-failed' || !session) {
        cachedAgent = null;
        await chrome.storage.local.remove('session');
      } else {
        await chrome.storage.local.set({ session });
      }
    },
  });
}

async function getAgent(): Promise<AtpAgent> {
  if (cachedAgent?.session) return cachedAgent;
  const { service = DEFAULT_SERVICE, session } = (await chrome.storage.local.get([
    'service',
    'session',
  ])) as Stored;
  if (!session) throw new Error('ログインしていません。設定画面からログインしてください');
  const agent = createAgent(service);
  // 保存済みのトークンでセッションを復元する（期限切れならリフレッシュトークンで自動更新される）
  await agent.resumeSession(session);
  cachedAgent = agent;
  return agent;
}

export async function getStatus(): Promise<SessionStatus> {
  const { service = DEFAULT_SERVICE, session } = (await chrome.storage.local.get([
    'service',
    'session',
  ])) as Stored;
  return session
    ? { loggedIn: true, service, handle: session.handle, did: session.did }
    : { loggedIn: false, service };
}

export async function login(service: string, identifier: string, password: string): Promise<SessionStatus> {
  const agent = createAgent(service);
  // 先頭の @ は付けていても付けていなくても受け付ける
  await agent.login({ identifier: identifier.trim().replace(/^@/, ''), password });
  await chrome.storage.local.set({ service });
  cachedAgent = agent;
  return getStatus();
}

export async function logout(): Promise<SessionStatus> {
  try {
    await cachedAgent?.logout();
  } catch {
    // サーバー側の失効に失敗しても、手元のトークンは必ず消す
  }
  cachedAgent = null;
  await chrome.storage.local.remove('session');
  return getStatus();
}

// リンクカードの埋め込み（embed）を作る。サムネイルのアップロードに失敗しても、画像なしのカードで投稿する
async function buildExternalEmbed(agent: AtpAgent, card: LinkCard) {
  let thumb;
  if (card.image) {
    try {
      const blob = await prepareThumb(card.image);
      if (blob) {
        const res = await agent.uploadBlob(blob, { encoding: blob.type });
        thumb = res.data.blob;
      }
    } catch (e) {
      console.warn('サムネイル画像を添付できませんでした', e);
    }
  }
  return {
    $type: 'app.bsky.embed.external',
    external: { uri: card.uri, title: card.title, description: card.description, thumb },
  };
}

export async function post(text: string, card?: LinkCard): Promise<PostResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('本文が空です');
  if (countGraphemes(trimmed) > MAX_GRAPHEMES) throw new Error(`本文が${MAX_GRAPHEMES}文字を超えています`);

  const agent = await getAgent();
  // URL・メンション・ハッシュタグを検出し、facet（リンクにする範囲。UTF-8のバイト位置）を自動で作る
  const rt = new RichText({ text: trimmed });
  await rt.detectFacets(agent);

  const res = await agent.post({
    text: rt.text,
    facets: rt.facets,
    embed: card ? await buildExternalEmbed(agent, card) : undefined,
    // 投稿の言語。フィードの言語フィルタで使われる
    langs: [navigator.language.split('-')[0]],
    createdAt: new Date().toISOString(),
  });
  return { uri: res.uri, webUrl: toWebUrl(res.uri) };
}
