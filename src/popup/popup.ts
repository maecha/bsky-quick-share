import { buildTextFromDraft, takeDraft } from '../lib/draft';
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

// 右クリックメニューからの下書きがあればそれを使い、なければ表示中のタブから本文を作る
async function initialText(): Promise<string> {
  const draft = await takeDraft();
  if (draft) return buildTextFromDraft(draft);
  // 前提：tabs 権限なしでも、ポップアップを開いた時点で activeTab により title/url を読める
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.url ? buildInitialText(tab.title ?? '', tab.url) : '';
}

async function init() {
  const status = await send({ type: 'GET_SESSION_STATUS' });
  if (!status.loggedIn) {
    loginRequired.hidden = false;
    return;
  }
  account.textContent = `@${status.handle}`;

  textarea.value = await initialText();

  form.hidden = false;
  updateCounter();
  // 本文の先頭にカーソルを置き、すぐにコメントを書き足せるようにする
  textarea.focus();
  textarea.setSelectionRange(0, 0);
}

async function share() {
  if (submit.disabled) return;
  submit.disabled = true;
  textarea.disabled = true;
  setStatus('投稿中…');
  try {
    const { webUrl } = await send({ type: 'POST_SHARE', text: textarea.value });
    setStatus('投稿しました ✓', 'success', { href: webUrl, label: '投稿を開く' });
  } catch (e) {
    setStatus(e instanceof Error ? e.message : String(e), 'error');
    textarea.disabled = false;
    updateCounter();
  }
}

textarea.addEventListener('input', updateCounter);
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
