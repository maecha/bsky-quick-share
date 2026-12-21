import { countGraphemes, MAX_GRAPHEMES } from './text';

// 右クリックメニューから投稿画面へ渡す「下書き」
// 前提：chrome.storage.session に一時保存し、投稿画面が開いたら読み取って削除する
export type Draft = {
  source: 'page' | 'selection' | 'link';
  url: string;
  title: string;
  quote?: string;
  createdAt: number;
};

const DRAFT_KEY = 'draft';
// メニュー操作から投稿画面が開くまでの猶予。これより古い下書きは使わない
const DRAFT_TTL_MS = 60_000;

export async function saveDraft(draft: Draft): Promise<void> {
  await chrome.storage.session.set({ [DRAFT_KEY]: draft });
}

// 下書きを1回だけ取り出す（取り出したら消す）
export async function takeDraft(): Promise<Draft | null> {
  const { [DRAFT_KEY]: draft } = (await chrome.storage.session.get(DRAFT_KEY)) as { draft?: Draft };
  if (!draft) return null;
  await chrome.storage.session.remove(DRAFT_KEY);
  return Date.now() - draft.createdAt <= DRAFT_TTL_MS ? draft : null;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

// 文字列を書記素単位で max 文字までに切り詰める（切った場合は末尾に … を付ける）
function truncate(text: string, max: number): string {
  if (max <= 0) return '';
  if (countGraphemes(text) <= max) return text;
  const parts = Array.from(segmenter.segment(text), (s) => s.segment);
  return parts.slice(0, max - 1).join('') + '…';
}

// 下書きから本文の初期値を作る。引用が長すぎる場合は、300文字に収まるように引用側を切り詰める
export function buildTextFromDraft(draft: Draft): string {
  const tail = draft.title ? `${draft.title}\n${draft.url}` : draft.url;
  const quote = draft.quote?.replace(/\s+/g, ' ').trim();
  if (!quote) return tail;
  // 「」と改行2つ（\n\n）のぶんを差し引いた残りを引用に使う
  const room = MAX_GRAPHEMES - countGraphemes(tail) - 4;
  const fitted = truncate(quote, room);
  return fitted ? `「${fitted}」\n\n${tail}` : tail;
}
