// KOTE 학습용(train.tsv)에서 감정별로 유독 자주 나오는 글자 조각(2~4글자)을 뽑는다.
// analyzer.js 가 부분 문자열로 찾기 때문에 형태소가 아니라 글자 조각 단위로 센다.
//
// 점수: lift = P(감정 | 조각) / P(감정). 조각이 든 댓글 중 그 감정 비율이 평균보다 몇 배인지.
// 최소 등장 수(MIN_DF)를 두어 우연히 몇 번 나온 조각은 뺀다.
//
// 실행: node tools/kote-candidates.mjs > data/kote-candidates.txt
import fs from 'node:fs';
import { load } from './kote-map.mjs';

const MIN_DF = 25, TOP = 70;
const rows = load(new URL('../data/kote/train.tsv', import.meta.url), fs);
const EMO = ['love', 'happy', 'proud', 'shy', 'surprise', 'confused', 'awkward', 'nervous', 'sad', 'angry', 'cold', 'sleepy'];

// 댓글마다 글자 조각 집합 (같은 댓글 안 중복은 한 번)
const df = new Map(), pos = Object.fromEntries(EMO.map((e) => [e, new Map()]));
const base = Object.fromEntries(EMO.map((e) => [e, 0]));
for (const r of rows) {
  const grams = new Set();
  for (const tok of r.text.split(/[^가-힣ㅋㅎㅠㅜ?!~♡♥]+/)) {
    for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= tok.length; i++) grams.add(tok.slice(i, i + n));
  }
  for (const g of grams) df.set(g, (df.get(g) || 0) + 1);
  for (const e of r.stage) { base[e]++; for (const g of grams) pos[e].set(g, (pos[e].get(g) || 0) + 1); }
}

const N = rows.length;
console.log(`# KOTE train ${N}개 댓글. 감정별 비율: ` + EMO.map((e) => `${e} ${(base[e] / N * 100).toFixed(1)}%`).join(', '));
for (const e of EMO) {
  const pe = base[e] / N;
  const list = [];
  for (const [g, c] of pos[e]) {
    const d = df.get(g);
    if (d < MIN_DF) continue;
    const p = c / d;
    list.push({ g, d, p, lift: p / pe });
  }
  // 긴 조각이 짧은 조각의 결과를 그대로 반복하면 짧은 쪽만 남긴다 (예: '고마워' 와 '고마워요')
  list.sort((a, b) => b.lift - a.lift || b.d - a.d);
  const kept = [];
  for (const x of list) {
    if (kept.some((k) => x.g.includes(k.g) && x.lift <= k.lift * 1.15)) continue;
    kept.push(x);
    if (kept.length >= TOP) break;
  }
  console.log(`\n## ${e} (기준 ${(pe * 100).toFixed(1)}%)`);
  console.log(kept.map((x) => `${x.g}\t${x.d}\t${(x.p * 100).toFixed(0)}%\t×${x.lift.toFixed(1)}`).join('\n'));
}
