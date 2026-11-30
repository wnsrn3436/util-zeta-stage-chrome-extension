// 테스트 브라우저에 열린 채팅방의 아바타를 data/avatars/<이름>.png 로 저장한다 (머리색 추출 확인용 표본).
// 실행: node tools/avatars.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const frame = list.find((t) => t.type === 'iframe' && t.url.includes('pingpong.ai/v1/index'));
if (!frame) { console.error('채팅 iframe 을 찾지 못했어요.'); process.exit(1); }
const ws = new WebSocket(frame.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
const res = await new Promise((r) => {
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) r(m); };
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: fs.readFileSync(path.join(ROOT, 'tools/avatar-dump.js'), 'utf8'), awaitPromise: true, returnByValue: true } }));
});
ws.close();
const dir = path.join(ROOT, 'data/avatars');
fs.mkdirSync(dir, { recursive: true });
// 주소 목록(data/avatars/index.json)에 합친다. 시험 페이지 demo/avatars.html 이 이 목록을 쓴다.
const indexFile = path.join(dir, 'index.json');
const index = fs.existsSync(indexFile) ? JSON.parse(fs.readFileSync(indexFile, 'utf8')) : {};
for (const a of res.result.result.value) {
  fs.writeFileSync(path.join(dir, a.name + '.png'), Buffer.from(a.png.split(',')[1], 'base64'));
  index[a.name] = a.src;
  console.log(a.name, a.natural);
}
fs.writeFileSync(indexFile, JSON.stringify(index, null, 1));
// file:// 페이지에서는 json 을 fetch 할 수 없어서 스크립트로도 남긴다.
fs.writeFileSync(path.join(dir, 'index.js'), '// tools/avatars.mjs 가 만든 아바타 주소 목록 (demo/avatars.html 시험용)\nwindow.AVATARS = ' + JSON.stringify(index, null, 1) + ';\n');
