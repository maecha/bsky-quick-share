// Bluesky の投稿は「書記素（grapheme）」単位で300文字まで
export const MAX_GRAPHEMES = 300;

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// 絵文字や結合文字も見た目どおり1文字として数える
export function countGraphemes(text: string): number {
  let n = 0;
  for (const _ of segmenter.segment(text)) n++;
  return n;
}

// 投稿本文の初期値を作る（v0.4 でテンプレートを設定できるようにする予定）
export function buildInitialText(title: string, url: string): string {
  return title ? `${title}\n${url}` : url;
}

// at://did:plc:xxx/app.bsky.feed.post/rkey を bsky.app の投稿URLに変換する
export function toWebUrl(atUri: string): string {
  const m = atUri.match(/^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/);
  return m ? `https://bsky.app/profile/${m[1]}/post/${m[2]}` : 'https://bsky.app/';
}
