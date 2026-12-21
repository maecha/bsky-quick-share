import { buildTextFromDraft, takeDraft, type Draft } from '../lib/draft';
import { findFirstUrl, type LinkCard } from '../lib/linkCard';
import { send } from '../lib/messages';
import { buildInitialText, countGraphemes, MAX_GRAPHEMES } from '../lib/text';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const account = $<HTMLSpanElement>('account');
const loginRequired = $<HTMLElement>('login-required');
const form = $<HTMLFormElement>('compose');
const textarea = $<HTMLTextAreaElement>('text');
const counter = $<HTMLSpanElement>('counter');
const statusEl = $<HTMLSpanElement>('status');
const submit = $<HTMLButtonElement>('submit');
const cardEl = $<HTMLDivElement>('card');
const cardLoading = $<HTMLDivElement>('card-loading');
const cardImage = $<HTMLImageElement>('card-image');

function setStatus(message: string, kind: 'error' | 'success' | 'muted' = 'muted', link?: { href: string; label: string }) {
  statusEl.className = kind;
  statusEl.textContent = message;
  if (link) {
    // innerHTML は使わず、要素を組み立てて差し込む（URLに予期しない文字が入っても安全にするため）
    const a = document.createElement('a');
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = link.label;
    statusEl.append(' ', a);
  }
}

// 文字数を数え、300文字を超えたら投稿ボタンを押せなくする
function updateCounter() {
  const n = countGraphemes(textarea.value.trim());
  counter.textContent = `${n} / ${MAX_GRAPHEMES}`;
  counter.classList.toggle('over', n > MAX_GRAPHEMES);
  submit.disabled = n === 0 || n > MAX_GRAPHEMES;
}

// ---- リンクカード ----
// 本文の最初のURLを監視し、変わったらカードを取り直す。× で外したURLは、別のURLに変わるまで表示しない

let cardUrl: string | null = null; // 今表示中（または取得中）のカードのURL
let card: LinkCard | null = null;
let dismissedUrl: string | null = null;
let cardRequest: Promise<void> = Promise.resolve();
let cardSeq = 0; // 古いリクエストの結果で上書きしないための通し番号
let debounceTimer: number | undefined;
// 右クリックの「リンクをシェア」では本文がURLだけなので、カードのタイトルを本文に補う
let fillTitleForUrl: string | null = null;

function renderCard() {
  cardEl.hidden = !card;
  if (!card) return;
  $('card-domain').textContent = new URL(card.uri).hostname;
  $('card-title').textContent = card.title;
  $('card-desc').textContent = card.description;
  cardImage.hidden = !card.image;
  if (card.image) cardImage.src = card.image;
  else cardImage.removeAttribute('src');
}

function refreshCard() {
  window.clearTimeout(debounceTimer);
  const url = findFirstUrl(textarea.value);
  if (url === cardUrl) return;

  cardUrl = url;
  card = null;
  const seq = ++cardSeq;
  if (!url || url === dismissedUrl) {
    cardLoading.hidden = true;
    renderCard();
    return;
  }
  cardLoading.hidden = false;
  renderCard();
  cardRequest = send({ type: 'FETCH_LINK_CARD', url })
    .catch(() => null) // カードが取れなくても投稿はできるので、エラーは表示しない
    .then((result) => {
      if (seq !== cardSeq) return;
      card = result;
      cardLoading.hidden = true;
      renderCard();
      fillTitle();
    });
}

// 入力のたびに取得しないよう、打ち終わって少し待ってから取得する
function scheduleRefreshCard() {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(refreshCard, 500);
}

function fillTitle() {
  if (!card?.title || card.uri !== fillTitleForUrl) return;
  // ユーザーが本文を書き換えていなければ、タイトルを先頭に足す
  if (textarea.value.trim() === fillTitleForUrl) {
    textarea.value = `${card.title}\n${fillTitleForUrl}`;
    updateCounter();
  }
  fillTitleForUrl = null;
}

$('card-remove').addEventListener('click', () => {
  dismissedUrl = cardUrl;
  card = null;
  renderCard();
});

// ---- 初期化と投稿 ----

// 右クリックメニューからの下書きがあればそれを使い、なければ表示中のタブから本文を作る
async function initialText(): Promise<{ text: string; draft: Draft | null }> {
  const draft = await takeDraft();
  if (draft) return { text: buildTextFromDraft(draft), draft };
  // 前提：tabs 権限なしでも、ポップアップを開いた時点で activeTab により title/url を読める
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return { text: tab?.url ? buildInitialText(tab.title ?? '', tab.url) : '', draft: null };
}

async function init() {
  const status = await send({ type: 'GET_SESSION_STATUS' });
  if (!status.loggedIn) {
    loginRequired.hidden = false;
    return;
  }
  account.textContent = `@${status.handle}`;

  const { text, draft } = await initialText();
  textarea.value = text;
  if (draft?.source === 'link') fillTitleForUrl = draft.url;

  form.hidden = false;
  updateCounter();
  refreshCard();
  // 本文の先頭にカーソルを置き、すぐにコメントを書き足せるようにする
  textarea.focus();
  textarea.setSelectionRange(0, 0);
}

// 投稿後にフォームを空に戻す。本文が空なので、投稿ボタンは押せない状態になる
function resetForm() {
  textarea.value = '';
  textarea.disabled = false;
  window.clearTimeout(debounceTimer);
  cardSeq++; // 取得中のカードがあっても、その結果を表示しない
  cardUrl = null;
  card = null;
  dismissedUrl = null;
  fillTitleForUrl = null;
  cardLoading.hidden = true;
  renderCard();
  updateCounter();
  textarea.focus();
}

async function share() {
  if (submit.disabled) return;
  submit.disabled = true;
  textarea.disabled = true;
  setStatus('投稿中…');
  try {
    // 入力直後でカードの取得待ちが残っていれば、反映してから投稿する
    refreshCard();
    await cardRequest;
    const { webUrl } = await send({ type: 'POST_SHARE', text: textarea.value, card: card ?? undefined });
    resetForm();
    setStatus('投稿しました ✓', 'success', { href: webUrl, label: '投稿を開く' });
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error');
    textarea.disabled = false;
    updateCounter();
  }
}

textarea.addEventListener('input', () => {
  updateCounter();
  scheduleRefreshCard();
});
textarea.addEventListener('keydown', (e) => {
  // ⌘+Enter（macOS）または Ctrl+Enter で投稿する。日本語入力の変換確定中は無視する
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) {
    e.preventDefault();
    void share();
  }
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  void share();
});
$('cancel').addEventListener('click', () => window.close());
$('open-options').addEventListener('click', () => chrome.runtime.openOptionsPage());

init().catch((e) => {
  form.hidden = false;
  setStatus(e instanceof Error ? e.message : String(e), 'error');
});
