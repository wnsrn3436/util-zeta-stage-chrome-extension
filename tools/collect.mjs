// 테스트 브라우저에 열린 제타 채팅방의 말풍선을 전부 모아 data/zeta/<방 id>.json 으로 저장한다.
// 읽기만 한다 (tools/collect.js 가 목록을 스크롤하며 모은다).
// 실행: node tools/collect.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page' && /zeta-ai\.io\/ko\/rooms\//.test(t.url));
const frame = list.find((t) => t.type === 'iframe' && t.url.includes('pingpong.ai/v1/index'));
if (!page || !frame) { console.error('열린 채팅방을 찾지 못했어요.'); process.exit(1); }
const id = page.url.match(/[0-9a-f-]{36}/)[0];

const ws = new WebSocket(frame.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
const res = await new Promise((r) => {
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m); };
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: fs.readFileSync(path.join(ROOT, 'tools/collect.js'), 'utf8'), awaitPromise: true, returnByValue: true } }));
});
ws.close();
const data = JSON.parse(res.result.result.value);
if (data.error) { console.error(data.error); process.exit(1); }
data.room = id; data.collectedAt = new Date().toISOString();
fs.mkdirSync(path.join(ROOT, 'data/zeta'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/zeta', id + '.json'), JSON.stringify(data, null, 1));
console.log(`${id}: 말풍선 ${data.count}개`);
