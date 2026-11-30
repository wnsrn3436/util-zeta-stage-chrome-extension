// 열린 채팅방 아바타로 머리색 추출을 확인한다. 결과 표와 비교 그림(data/avatars/check-<방>.png)을 남긴다.
// 실행: node tools/avatar-check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find((t) => t.type === 'page' && /zeta-ai\.io\/ko\/rooms\//.test(t.url));
const frame = list.find((t) => t.type === 'iframe' && t.url.includes('pingpong.ai/v1/index'));
if (!frame) { console.error('채팅 iframe 을 찾지 못했어요.'); process.exit(1); }
const ws = new WebSocket(frame.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const ev = (expression) => new Promise((r) => {
  const my = ++id;
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === my) r(m.result); };
  ws.send(JSON.stringify({ id: my, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});
await ev(fs.readFileSync(path.join(ROOT, 'src/avatar.js'), 'utf8'));
const r = await ev(fs.readFileSync(path.join(ROOT, 'tools/avatar-probe.js'), 'utf8'));
ws.close();
if (r.exceptionDetails) { console.error(JSON.stringify(r.exceptionDetails, null, 1)); process.exit(1); }
const { out, png } = r.result.value;
for (const o of out) console.log(`${o.name}\t머리 ${o.hair}\t옷 ${o.cloth}\t길이 ${o.hairLength} (옆 비율 ${o.sideRatio == null ? '-' : o.sideRatio.toFixed(2)})\t얼굴 ${o.face ? [o.face.l, o.face.t, o.face.r, o.face.b].join(',') : '못 찾음'} 피부 ${o.skinN} 머리영역 ${o.regionN}\t(${o.size}px)`);
const room = page ? page.url.match(/[0-9a-f-]{36}/)[0].slice(0, 8) : 'room';
fs.mkdirSync(path.join(ROOT, 'data/avatars'), { recursive: true });
const file = path.join(ROOT, 'data/avatars', `check-${room}.png`);
fs.writeFileSync(file, Buffer.from(png.split(',')[1], 'base64'));
console.log('비교 그림:', path.relative(ROOT, file));
