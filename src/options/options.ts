import { DEFAULT_SERVICE } from '../lib/constants';
import { send, type SessionStatus } from '../lib/messages';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const loggedIn = $<HTMLElement>('logged-in');
const form = $<HTMLFormElement>('login-form');
const identifier = $<HTMLInputElement>('identifier');
const password = $<HTMLInputElement>('password');
const service = $<HTMLInputElement>('service');
const statusEl = $<HTMLSpanElement>('status');
const loginButton = $<HTMLButtonElement>('login');

// アプリパスワードは「英数字4文字 × 4組」をハイフンでつないだ形式
const APP_PASSWORD_PATTERN = /^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/i;

function render(status: SessionStatus) {
  loggedIn.hidden = !status.loggedIn;
  form.hidden = status.loggedIn;
  service.value = status.service || DEFAULT_SERVICE;
  if (status.loggedIn) {
    $('handle').textContent = `@${status.handle}`;
    $('current-service').textContent = status.service;
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  // アプリパスワード以外（普段のパスワード）を入れてしまうのを防ぐ
  if (!APP_PASSWORD_PATTERN.test(password.value.trim())) {
    statusEl.className = 'error';
    statusEl.textContent = 'アプリパスワード（xxxx-xxxx-xxxx-xxxx の形式）を入力してください';
    return;
  }
  loginButton.disabled = true;
  statusEl.className = 'muted';
  statusEl.textContent = 'ログイン中…';
  try {
    const status = await send({
      type: 'LOGIN',
      service: service.value.trim().replace(/\/+$/, ''),
      identifier: identifier.value,
      password: password.value.trim(),
    });
    password.value = '';
    statusEl.textContent = '';
    render(status);
  } catch (err) {
    statusEl.className = 'error';
    statusEl.textContent = `ログインに失敗しました：${err instanceof Error ? err.message : String(err)}`;
  } finally {
    loginButton.disabled = false;
  }
});

$('logout').addEventListener('click', async () => {
  render(await send({ type: 'LOGOUT' }));
});

send({ type: 'GET_SESSION_STATUS' }).then(render);
