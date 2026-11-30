// 테스트 브라우저(9333 포트, tools/browser.mjs 로 띄움)의 대상 하나에서 JS 식을 실행하고 결과를 출력한다.
//
// 실행: node tools/cdp.mjs <대상 URL 일부> <JS 식 또는 @파일>
//   예: node tools/cdp.mjs pingpong.ai "document.title"
//       node tools/cdp.mjs pingpong.ai @tools/replay.js
//       node tools/cdp.mjs zeta-ai.io/ko/rooms --shot out.png   (화면 캡처, 페이지 대상만)
import fs from 'node:fs';

const [needle, expr, out] = process.argv.slice(2);
if (needle === '--open') {
  const t = await (await fetch('http://127.0.0.1:9333/json/new?' + expr, { method: 'PUT' })).json();
  console.log('열림:', t.url); process.exit(0);
}
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
if (!needle) { for (const t of list) console.log(t.type.padEnd(8), t.url.slice(0, 120)); process.exit(0); }
const target = list.find((t) => t.url.includes(needle) && (t.type === 'iframe' || t.type === 'page'));
if (!target) { console.error('대상을 찾지 못했어요. 목록:'); for (const t of list) console.error(' ', t.type, t.url.slice(0, 100)); process.exit(1); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((r) => { const m = { id: ++id, method, params }; pending.set(m.id, r); ws.send(JSON.stringify(m)); });

if (expr === '--shot') {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(out || 'shot.png', Buffer.from(r.result.data, 'base64'));
  console.log('저장:', out || 'shot.png');
} else {
  const src = expr.startsWith('@') ? fs.readFileSync(expr.slice(1), 'utf8') : expr;
  const r = await send('Runtime.evaluate', { expression: src, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.error(JSON.stringify(r.result.exceptionDetails, null, 1));
  const v = r.result?.result?.value;
  console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1));
}
ws.close();
