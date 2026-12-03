// AI 이력서 챗봇 위젯: 오른쪽 아래 버튼 + 채팅창
const MAX_LEN = 500;
const MAX_HISTORY = 6; // 서버(api/chat.js)와 동일: 최근 3턴
const STORAGE_KEY = 'resume-chat-history';
const WELCOME = '안녕하세요! 김태진 님의 프로필 문서를 바탕으로 답해 드리는 AI 챗봇이에요. 프로젝트, 역할, 기술 스택 등 궁금한 점을 물어보세요.';

const fab = document.querySelector('.chat-fab');
const panel = document.getElementById('chat-panel');
const list = panel.querySelector('.chat-messages');
const suggestions = panel.querySelector('.chat-suggestions');
const form = panel.querySelector('.chat-form');
const input = form.querySelector('textarea');
const sendBtn = form.querySelector('button[type="submit"]');
const counter = form.querySelector('.chat-count');
const notice = form.querySelector('.chat-notice');

const NOT_READY = '챗봇 준비 중입니다. 조금만 기다려 주세요!';

let history = loadHistory();
let pending = false;
let ready = true; // 서버에 API 키가 없으면 false

function loadHistory() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHistory() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // 저장 불가(사생활 보호 모드 등)여도 대화는 계속 가능
  }
}

function addMessage(role, text, { source, isError, isNotice } = {}) {
  const item = document.createElement('div');
  item.className = `chat-msg chat-msg-${role}${isError ? ' chat-msg-error' : ''}${isNotice ? ' chat-msg-notice' : ''}`;

  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  bubble.textContent = text;
  item.append(bubble);

  // 답변 하단 출처 표시 (예: "출처: profile.pdf")
  if (source) {
    const src = document.createElement('div');
    src.className = 'chat-sources';
    const label = document.createElement('span');
    label.textContent = '출처:';
    const tag = document.createElement('span');
    tag.className = 'chat-source';
    tag.textContent = source;
    src.append(label, tag);
    item.append(src);
  }

  list.append(item);
  list.scrollTop = list.scrollHeight;
  return item;
}

function addTyping() {
  const item = document.createElement('div');
  item.className = 'chat-msg chat-msg-assistant';
  item.innerHTML = '<div class="chat-bubble chat-typing" aria-label="답변 작성 중"><span></span><span></span><span></span></div>';
  list.append(item);
  list.scrollTop = list.scrollHeight;
  return item;
}

function renderAll() {
  list.replaceChildren();
  addMessage('assistant', WELCOME);
  history.forEach((m) => addMessage(m.role, m.content, { source: m.source }));
  if (!ready) addMessage('assistant', NOT_READY, { isNotice: true });
  suggestions.hidden = !ready;
}

function setNotReady() {
  if (!ready) return;
  ready = false;
  input.disabled = true;
  input.placeholder = '챗봇 준비 중입니다';
  sendBtn.disabled = true;
  suggestions.hidden = true;
  addMessage('assistant', NOT_READY, { isNotice: true });
}

async function checkReady() {
  try {
    const res = await fetch('/api/chat', { signal: AbortSignal.timeout(10_000) });
    const data = await res.json();
    if (data.ready === false) setNotReady();
  } catch {
    // 상태 확인 실패 시엔 입력을 막지 않음 — 전송할 때 오류 안내가 표시됨
  }
}

function showNotice(text) {
  notice.textContent = text;
  notice.hidden = !text;
}

function updateCounter() {
  const len = input.value.length;
  counter.textContent = `${len}/${MAX_LEN}`;
  counter.classList.toggle('over', len >= MAX_LEN);
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
}

function setPending(value) {
  pending = value;
  sendBtn.disabled = value || !ready;
  input.setAttribute('aria-busy', String(value));
}

async function send(text) {
  const message = text.trim();
  if (pending || !ready) return;
  if (!message) return showNotice('질문을 입력해 주세요.');
  if (message.length > MAX_LEN) return showNotice(`질문은 ${MAX_LEN}자 이내로 입력해 주세요.`);

  showNotice('');
  suggestions.hidden = true;
  addMessage('user', message);
  input.value = '';
  updateCounter();
  setPending(true);
  const typing = addTyping();

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        history: history.map(({ role, content }) => ({ role, content })),
      }),
      signal: AbortSignal.timeout(40_000),
    });
    const data = await res.json().catch(() => ({}));
    typing.remove();

    if (data.code === 'not_ready') {
      setNotReady();
      return;
    }
    if (!res.ok || typeof data.answer !== 'string') {
      addMessage('assistant', data.error || '답변을 받지 못했어요. 잠시 후 다시 시도해 주세요.', { isError: true });
      return;
    }

    addMessage('assistant', data.answer, { source: data.source });
    history.push({ role: 'user', content: message }, { role: 'assistant', content: data.answer, source: data.source });
    history = history.slice(-MAX_HISTORY);
    saveHistory();
  } catch (err) {
    typing.remove();
    const msg = err.name === 'TimeoutError'
      ? '응답이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.'
      : '서버에 연결할 수 없어요. 네트워크 상태를 확인해 주세요.';
    addMessage('assistant', msg, { isError: true });
  } finally {
    setPending(false);
    suggestions.hidden = !ready;
    if (ready) input.focus();
  }
}

function setOpen(open) {
  panel.classList.toggle('open', open);
  fab.setAttribute('aria-expanded', String(open));
  if (open) input.focus();
}

fab.addEventListener('click', () => setOpen(!panel.classList.contains('open')));
panel.querySelector('.chat-close').addEventListener('click', () => setOpen(false));
panel.querySelector('.chat-reset').addEventListener('click', () => {
  history = [];
  saveHistory();
  renderAll();
  showNotice('');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && panel.classList.contains('open')) setOpen(false);
});

suggestions.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (btn) send(btn.textContent);
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  send(input.value);
});
input.addEventListener('keydown', (e) => {
  // 한글 조합 중 Enter는 무시 (마지막 글자 중복 전송 방지)
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send(input.value);
  }
});
input.addEventListener('input', () => {
  updateCounter();
  if (input.value.trim()) showNotice('');
});

input.maxLength = MAX_LEN;
updateCounter();
renderAll();
checkReady();
