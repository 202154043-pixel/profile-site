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

// ---------------------------------------------------------------------
// 추천 질문 (화면에서만 처리, API 호출 없음)
//   직전 질문·답변에 들어 있는 키워드로 대화 주제를 고르고, 그 주제의 질문을 2~3개 보여 줍니다.
//   질문에 있는 키워드는 답변보다 2배로 셉니다. 이미 물어본 질문은 다시 나오지 않습니다.
// ---------------------------------------------------------------------
const MAX_SUGGESTIONS = 3;
const MIN_SUGGESTIONS = 2;
const ASKED_KEY = 'resume-chat-asked';
const START = ['대표 프로젝트는?', '수상 경력 알려줘', '시연 볼 수 있어?'];
const TOPICS = [
  { keywords: ['수상', '상장', '공모전', '대회', '장려상', '우수상', '경진'],
    questions: ['캡스톤 장려상은 어떤 대회야?', '순천시 AI 공모전에선 뭘 제안했어?', '해양시민 공모전 수상작은?'] },
  { keywords: ['시연', '데모', '체험', '직접', '볼 수', 'pdf', 'qr'],
    questions: ['Radar Safe 시연 화면 구성은?', '나무톡 체험 방법은?', '휴대폰으로도 볼 수 있어?'] },
  { keywords: ['radar', '레이더', '캡스톤', '귀가', '안전 앱', '팀장'],
    questions: ['Radar Safe에서 맡은 역할은?', 'Radar Safe의 AI 기능은?', 'Radar Safe 시연 볼 수 있어?'] },
  { keywords: ['나무톡', '나무', '과일', '가족'],
    questions: ['나무톡 수익 모델은?', '나무톡 체험 방법은?', '나무톡 기획서 볼 수 있어?'] },
  { keywords: ['올리브영', '리디자인', 'figma', 'ux', '디자인'],
    questions: ['올리브영 리디자인은 뭘 했어?', 'UX 리서치는 어떻게 했어?', '디자인 강점은?'] },
  { keywords: ['기술', '스택', '언어', 'python', 'sql', 'c++', 'flutter', 'firebase'],
    questions: ['Python, SQL도 해 봤어?', 'Flutter로 뭘 만들었어?', 'AI 관련 경험은?'] },
  { keywords: ['테스트', 'qa', '품질', '결함'],
    questions: ['테스트케이스는 몇 개 썼어?', '자동 테스트는 어떻게 했어?', 'More Projects에는 뭐가 있어?'] },
  { keywords: ['기획', '설계', '문서', 'srs', '유스케이스', 'dfd', '아키텍처'],
    questions: ['어떤 설계 문서를 써 봤어?', 'Clean Architecture는 어떻게 적용했어?', '기획 역량을 보여 주는 프로젝트는?'] },
  { keywords: ['ai', 'rag', 'mcp', '챗봇', 'llm', 'claude', 'chatgpt'],
    questions: ['AI 관련 경험은?', '이 챗봇은 어떻게 만들었어?', 'Excel MCP 재고관리 AI는 뭐야?'] },
  { keywords: ['프로젝트', '포트폴리오', '작업'],
    questions: ['대표 프로젝트는?', 'More Projects에는 뭐가 있어?', 'EMO-LOG는 어떤 프로젝트야?'] },
];
const ALL_QUESTIONS = new Set([...START, ...TOPICS.flatMap((t) => t.questions)]);

let history = loadHistory();
let asked = new Set(loadJson(ASKED_KEY, []));
let shownSuggestions = [];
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

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(sessionStorage.getItem(key));
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function saveAsked() {
  try {
    sessionStorage.setItem(ASKED_KEY, JSON.stringify([...asked]));
  } catch {
    // 저장 불가여도 동작에는 문제 없음
  }
}

const countHits = (text, keywords) => keywords.reduce((n, k) => n + (text.includes(k) ? 1 : 0), 0);

// 직전 질문(가중치 2)과 답변(가중치 1)으로 주제 점수를 매겨 높은 순으로 돌려줌
function rankTopics(question, answer) {
  const q = question.toLowerCase();
  const a = answer.toLowerCase();
  return TOPICS
    .map((t) => ({ t, score: countHits(q, t.keywords) * 2 + countHits(a, t.keywords) }))
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .map((x) => x.t);
}

// 직전 대화 주제에 맞는 질문 2~3개를 고름. 모자라면 다음 주제 → 시작 질문 순으로 채움
function updateSuggestions(question = '', answer = '') {
  const picks = [];
  const add = (list, limit) => {
    for (const s of list) {
      if (picks.length >= limit) return;
      if (!asked.has(s) && s !== question && !picks.includes(s)) picks.push(s);
    }
  };
  const [best, ...rest] = rankTopics(question, answer);
  if (best) add(best.questions, MAX_SUGGESTIONS);
  for (const t of rest) add(t.questions, MIN_SUGGESTIONS);
  add(START, picks.length ? MIN_SUGGESTIONS : MAX_SUGGESTIONS);
  for (const t of TOPICS) add(t.questions, MIN_SUGGESTIONS);
  shownSuggestions = picks;
  renderSuggestions();
}

function renderSuggestions() {
  suggestions.replaceChildren(...shownSuggestions.map((q) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    return b;
  }));
  suggestions.hidden = !ready || pending || shownSuggestions.length === 0;
}

function resetSuggestions() {
  asked = new Set();
  saveAsked();
  updateSuggestions();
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
  // 새로고침해도 마지막 대화 주제에 맞춰 추천 질문을 다시 고름
  const lastQ = history.findLast((m) => m.role === 'user')?.content ?? '';
  const lastA = history.findLast((m) => m.role === 'assistant')?.content ?? '';
  updateSuggestions(lastQ, lastA);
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
  // 추천 질문과 같은 질문이면(직접 입력해도) 다시 추천하지 않음
  if (ALL_QUESTIONS.has(message)) {
    asked.add(message);
    saveAsked();
  }
  let answerText = '';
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
    answerText = data.answer;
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
    updateSuggestions(message, answerText);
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
  resetSuggestions();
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
