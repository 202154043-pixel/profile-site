# 김태진 프로필 사이트

정적 프로필 페이지 + PDF 기반 RAG 챗봇(Vercel 서버리스 API) 구조입니다.

## 로컬 실행

```bash
npm install            # 처음 한 번 (openai, unpdf)
npm run build:rag      # PDF → rag/vectors.json 생성 (PDF를 바꿀 때마다)
npm run dev            # → http://localhost:3000
```

Node.js 22 이상이 필요합니다. 포트를 바꾸려면 `PORT=4000 npm run dev`.

## 폴더 구조

```
profile-site/
├── public/              # 웹페이지 (Vercel이 정적 파일로 서빙)
│   ├── index.html
│   ├── css/style.css, chat.css
│   └── js/main.js, chat.js   # chat.js = 오른쪽 아래 챗봇 위젯
├── api/
│   └── chat.js          # 챗봇 API: 검색 → ChatGPT 답변 (RAG 6~9단계)
├── rag/
│   ├── profile.md       # 챗봇이 참고하는 원본 문서 (텍스트로 직접 수정)
│   ├── profile.pdf      # 예전 원본 문서 (profile.md가 있으면 사용 안 함)
│   └── vectors.json     # Chunk + 임베딩 벡터 (build:rag로 생성, git에 커밋)
├── scripts/
│   ├── build-rag.mjs    # 인덱싱: 문서 읽기 → Chunk → 임베딩 → 저장 (RAG 1~5단계)
│   └── dev-server.mjs   # 로컬 개발 서버 (Vercel 배포에는 포함 안 됨)
├── .env.example         # 환경변수 템플릿
└── vercel.json
```

## RAG 동작 흐름

**인덱싱 — `npm run build:rag` (미리 한 번)**

1. `rag/profile.md` 읽기 (없으면 `rag/profile.pdf`)
2. 텍스트 추출 (페이지 번호 등 불필요한 줄 제거)
3. 500자 단위 Chunk로 나누기 (100자씩 겹침)
4. OpenAI Embedding(`text-embedding-3-small`)으로 각 Chunk를 벡터로 변환
5. `rag/vectors.json`에 Chunk 원문과 벡터 저장

**질의 — `POST /api/chat` (질문마다)**

6. 질문을 임베딩하고 코사인 유사도로 가장 관련 있는 Chunk 3개 검색
7. 검색된 Chunk를 Context로 ChatGPT API(기본 `gpt-4.1-mini`)에 전달
8. 문서 내용만 근거로 답변, 문서에 없으면 모른다고 답변
9. 문서에서 답을 찾은 경우 답변 하단에 `출처: profile.md` 표시

그 밖에: 질문 500자 제한, 최근 3턴 대화 기억, 오류 안내, 키가 없으면 "챗봇 준비 중입니다" 표시.

## 환경변수 (API 키)

API 키는 코드에 넣지 않고 환경변수로만 읽습니다 (`process.env.OPENAI_API_KEY`).

- **로컬**: `cp .env.example .env.local` 후 `.env.local`에 키 입력. `.gitignore`로 커밋이 막혀 있습니다.
- **Vercel**: Project Settings → Environment Variables에 `OPENAI_API_KEY` 등록.

## Vercel 배포

1. `npm run build:rag`로 `rag/vectors.json`을 만들고 **함께 커밋**한 뒤 GitHub에 push
2. Vercel에서 Import → Framework Preset은 **Other**, 빌드 설정은 기본값 그대로
3. 환경변수 등록 후 Deploy

`vercel.json`이 `public/`을 정적 출력 폴더로 지정하고, `api/chat.js`가 `rag/vectors.json`을 읽을 수 있도록 함수에 포함시킵니다.
경로는 모두 `process.cwd()` 기준 상대경로라 로컬과 Vercel에서 똑같이 동작합니다.

## 문서를 수정하려면

`rag/profile.md`를 수정 → `npm run build:rag` → `rag/vectors.json` 커밋 & push.

## 수정할 곳

- `public/index.html`의 연락처(이메일, GitHub)는 placeholder입니다 — `TODO` 주석 참고
