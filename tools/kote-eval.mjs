// KOTE 테스트용(test.tsv, 사전 고를 때 보지 않은 5천 개)으로 감정 판정 정확도를 잰다.
// 댓글 하나를 대사(dialogue)로 넣고, analyzer 가 낸 감정이 그 댓글의 KOTE 라벨(12종으로 바꾼 것)에 들어 있는지 본다.
//
// - 정밀도: 판정한 감정 중 맞은 비율. 무대에 엉뚱한 감정이 뜨는 정도를 본다.
// - 재현율: 라벨에 있는 감정 중 잡아낸 비율.
// - 잡힌 비율: 감정이 하나라도 판정된 댓글 비율.
// - 기준 정밀도: 아무 댓글에 그 감정을 찍었을 때 맞을 확률 (= 그 감정 라벨 비율). 이보다 높아야 의미가 있다.
//
// 실행: node tools/kote-eval.mjs [rules 파일]   (기본 src/rules.js)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { load } from './kote-map.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const rulesFile = process.argv[2] || path.join(root, 'src/rules.js');
const ctx = { globalThis: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(rulesFile, 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'src/analyzer.js'), 'utf8'), ctx);
const ZS = ctx.globalThis.ZS;

const rows = load(path.join(root, 'data/kote/test.tsv'), fs);
const EMO = ZS.RULES.emotions.map((e) => e.id);
const st = Object.fromEntries(EMO.map((e) => [e, { tp: 0, fp: 0, fn: 0, base: 0 }]));
let hitRows = 0;
for (const r of rows) {
  const ev = ZS.analyze({ speaker: 'x', narration: [], dialogue: [r.text] });
  const pred = new Set(ev.emotions), gold = new Set(r.stage);
  if (pred.size) hitRows++;
  for (const e of EMO) {
    if (gold.has(e)) st[e].base++;
    if (pred.has(e) && gold.has(e)) st[e].tp++;
    else if (pred.has(e)) st[e].fp++;
    else if (gold.has(e)) st[e].fn++;
  }
}
const pct = (a, b) => (b ? (a / b * 100).toFixed(0) + '%' : '-');
let TP = 0, FP = 0, FN = 0;
console.log(`KOTE test ${rows.length}개, 규칙: ${path.relative(root, rulesFile)}`);
console.log('감정\t판정 수\t정밀도\t기준\t재현율');
for (const e of EMO) {
  const s = st[e]; TP += s.tp; FP += s.fp; FN += s.fn;
  console.log(`${e}\t${s.tp + s.fp}\t${pct(s.tp, s.tp + s.fp)}\t${pct(s.base, rows.length)}\t${pct(s.tp, s.tp + s.fn)}`);
}
console.log(`전체\t${TP + FP}\t${pct(TP, TP + FP)}\t\t${pct(TP, TP + FN)}`);
console.log(`감정이 잡힌 댓글: ${pct(hitRows, rows.length)}`);
