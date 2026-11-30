// 테스트용 브라우저 실행기 (Chrome 또는 Edge)
//
// - 전용 프로필로 창을 띄우고, 이 폴더의 확장을 언팩 상태로 로드한 뒤 제타를 연다.
// - 매번 현재 소스를 새로 로드하므로 코드를 고친 뒤 창을 닫고 다시 실행하면 바로 반영된다.
// - 프로필은 %LOCALAPPDATA%\zeta-stage-<브라우저> 에 남아서 제타 로그인이 유지된다.
//   (Edge 는 예전 이름 zeta-stage-test 를 그대로 쓴다)
// - 최신 크로미움은 --load-extension 을 막아서 CDP 의 Extensions.loadUnpacked 를 쓴다 (파이프 전용).
// - 9333 포트도 열어 두어 tools/cdp.mjs 로 채팅 iframe 안을 살펴볼 수 있다. 한 번에 한 브라우저만 띄운다.
//
// 실행: node tools/browser.mjs [chrome|edge] [시작 URL]   (기본 chrome)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const kind = ['chrome', 'edge'].includes(args[0]) ? args.shift() : 'chrome';
const startUrl = args[0] || 'https://zeta-ai.io/ko';

const CANDIDATES = {
  chrome: [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  ],
  edge: [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ],
};
const EXE = CANDIDATES[kind].find((p) => fs.existsSync(p));
if (!EXE) { console.error(`${kind} 를 찾지 못했어요.`); process.exit(1); }
const PROFILE = path.join(process.env.LOCALAPPDATA, kind === 'edge' ? 'zeta-stage-test' : 'zeta-stage-chrome');

const proc = spawn(EXE, [
  '--remote-debugging-pipe', '--remote-debugging-port=9333', '--enable-unsafe-extension-debugging',
  `--user-data-dir=${PROFILE}`, '--no-first-run', '--no-default-browser-check',
  // 창이 가려져 있어도 애니메이션이 멈추지 않게 한다 (자동 캡처 테스트용).
  '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

const wr = proc.stdio[3], rd = proc.stdio[4];
let id = 0, buf = '';
const pending = new Map();
rd.on('data', (d) => {
  buf += d.toString('utf8');
  let i;
  while ((i = buf.indexOf('\0')) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  }
});
rd.on('error', () => {});
const send = (method, params = {}) => new Promise((r) => {
  const m = { id: ++id, method, params }; pending.set(m.id, r);
  wr.write(JSON.stringify(m) + '\0');
});

const res = await send('Extensions.loadUnpacked', { path: ROOT });
if (res.error) {
  console.error('확장 로드 실패:', res.error.message);
  console.error('같은 프로필의 테스트 창이 이미 열려 있으면 닫고 다시 실행하세요.');
  process.exit(1);
}
await send('Target.createTarget', { url: startUrl });
const ver = await send('Browser.getVersion');

console.log(`${kind} ${ver.result ? ver.result.product : ''} 확장 로드됨: ${res.result.id}`);
console.log('창을 닫으면 이 창도 끝나요.');

proc.on('exit', () => process.exit(0));
