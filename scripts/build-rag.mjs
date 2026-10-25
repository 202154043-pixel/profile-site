// =====================================================================
// RAG 인덱싱 스크립트 (1~5단계)  —  실행: npm run build:rag
//
// PDF를 미리 "검색 가능한 벡터"로 바꿔 rag/vectors.json 에 저장합니다.
// 챗봇(api/chat.js)은 질문이 올 때마다 이 파일만 읽어서 검색하므로,
// PDF를 수정했다면 이 스크립트를 다시 실행하고 vectors.json 을 커밋하세요.
// =====================================================================
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { extractText, getDocumentProxy } from 'unpdf';
import OpenAI from 'openai';

// 경로는 모두 프로젝트 폴더 기준 상대경로 (npm run 은 프로젝트 루트에서 실행됨)
const PDF_FILE = path.join(process.cwd(), 'rag', 'profile.pdf');
const VECTOR_FILE = path.join(process.cwd(), 'rag', 'vectors.json');

const EMBEDDING_MODEL = 'text-embedding-3-small';
const CHUNK_SIZE = 500; // Chunk 하나의 글자 수
const CHUNK_OVERLAP = 100; // 앞뒤 Chunk가 겹치는 글자 수

// API 키는 .env.local 에서 환경변수로만 읽습니다.
if (existsSync('.env.local')) process.loadEnvFile('.env.local');
if (!process.env.OPENAI_API_KEY) {
  console.error('OPENAI_API_KEY 환경변수가 없습니다. .env.local 을 확인하세요.');
  process.exit(1);
}
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ---------------------------------------------------------------------
// 1단계. PDF 파일 읽기
//   rag 폴더의 PDF를 바이트(Uint8Array)로 읽어 PDF 문서 객체로 엽니다.
// ---------------------------------------------------------------------
const pdfBytes = new Uint8Array(await readFile(PDF_FILE));
const pdf = await getDocumentProxy(pdfBytes);

// ---------------------------------------------------------------------
// 2단계. 텍스트 추출
//   모든 페이지의 글자를 하나의 문자열로 합칩니다.
//   페이지 번호(숫자만 있는 줄)나 글머리표(•)처럼 의미 없는 줄은 지웁니다.
// ---------------------------------------------------------------------
const { totalPages, text: rawText } = await extractText(pdf, { mergePages: true });
const text = rawText
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !/^(\d+|•)$/.test(line))
  .join('\n');
console.log(`1-2) PDF 읽기 완료: ${totalPages}페이지, ${text.length}자`);

// ---------------------------------------------------------------------
// 3단계. Chunk 나누기
//   문서 전체를 한 번에 넣으면 검색이 부정확하므로 작은 조각(Chunk)으로 자릅니다.
//   CHUNK_SIZE 글자씩 자르되, 문장이 경계에서 잘려 의미가 끊기지 않도록
//   CHUNK_OVERLAP 글자만큼 앞 Chunk와 겹치게 합니다.
// ---------------------------------------------------------------------
function splitIntoChunks(source) {
  const chunks = [];
  for (let start = 0; start < source.length; start += CHUNK_SIZE - CHUNK_OVERLAP) {
    chunks.push(source.slice(start, start + CHUNK_SIZE));
    if (start + CHUNK_SIZE >= source.length) break;
  }
  return chunks;
}
const chunks = splitIntoChunks(text);
console.log(`3) Chunk 나누기 완료: ${chunks.length}개 (각 ${CHUNK_SIZE}자, ${CHUNK_OVERLAP}자 겹침)`);

// ---------------------------------------------------------------------
// 4단계. OpenAI Embedding
//   각 Chunk를 숫자 배열(벡터)로 바꿉니다. 의미가 비슷한 글일수록 벡터도 가깝습니다.
//   여러 Chunk를 한 번의 요청으로 보내 임베딩합니다.
// ---------------------------------------------------------------------
const response = await openai.embeddings.create({ model: EMBEDDING_MODEL, input: chunks });
console.log(`4) 임베딩 완료: 벡터 크기 ${response.data[0].embedding.length}`);

// ---------------------------------------------------------------------
// 5단계. Vector 저장
//   Chunk 원문과 벡터를 짝지어 JSON 파일로 저장합니다. 이 파일이 간단한 "벡터 DB" 역할을 합니다.
//   (질문 임베딩도 같은 모델을 써야 하므로 모델 이름도 함께 저장)
// ---------------------------------------------------------------------
const vectorStore = {
  source: 'profile.pdf',
  model: EMBEDDING_MODEL,
  createdAt: new Date().toISOString(),
  chunks: chunks.map((chunkText, i) => ({
    id: i,
    text: chunkText,
    embedding: response.data[i].embedding,
  })),
};
await writeFile(VECTOR_FILE, JSON.stringify(vectorStore));
console.log('5) 저장 완료: rag/vectors.json');
