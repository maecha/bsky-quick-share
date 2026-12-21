// リンクカード（URLのプレビュー）の取得と、サムネイル画像の準備
// 前提：カード情報は Bluesky 公式アプリも使う cardyb.bsky.app から取得する（任意のURLに使え、追加の権限が少なくて済む）

export type LinkCard = {
  uri: string;
  title: string;
  description: string;
  image?: string; // cardyb 経由の画像URL
};

const CARDYB = 'https://cardyb.bsky.app/v1/extract';
// Bluesky の外部リンクのサムネイル画像の上限（バイト）
const MAX_THUMB_BYTES = 1_000_000;
const MAX_THUMB_EDGE = 1200;

// 本文から最初の http(s) URL を取り出す。日本語の括弧や句読点はURLの一部とみなさない
const URL_PATTERN = /https?:\/\/[^\s<>"'「」『』（）()、。]+/;

export function findFirstUrl(text: string): string | null {
  const m = text.match(URL_PATTERN);
  // 文末の . や , などはURLから外す
  return m ? m[0].replace(/[.,!?;:]+$/, '') : null;
}

export async function fetchLinkCard(url: string): Promise<LinkCard | null> {
  const res = await fetch(`${CARDYB}?url=${encodeURIComponent(url)}`);
  if (!res.ok) return null;
  const data = (await res.json()) as { error?: string; title?: string; description?: string; image?: string };
  if (data.error || (!data.title && !data.description)) return null;
  return {
    uri: url,
    title: data.title ?? '',
    description: data.description ?? '',
    image: data.image || undefined,
  };
}

// サムネイル画像を取得し、1MBを超える場合は縮小・JPEG化して収める
// 前提：Service Worker で動かすため、DOM の canvas ではなく OffscreenCanvas を使う
export async function prepareThumb(imageUrl: string): Promise<Blob | null> {
  const res = await fetch(imageUrl);
  if (!res.ok) return null;
  const blob = await res.blob();
  if (!blob.type.startsWith('image/')) return null;
  if (blob.size <= MAX_THUMB_BYTES) return blob;

  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_THUMB_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // 画質を段階的に下げて上限に収める
  for (const quality of [0.85, 0.7, 0.5, 0.35]) {
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    if (out.size <= MAX_THUMB_BYTES) return out;
  }
  return null;
}
