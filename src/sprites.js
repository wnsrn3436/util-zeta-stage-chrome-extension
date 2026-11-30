// 손으로 찍은 캐릭터 부품. 28x36 격자.
//
// 부품은 왼쪽 절반(0~13열)만 그리고 오른쪽은 뒤집어 붙인다. 대칭이 아닌 칸(반사광, 머리 윤기,
// 포니테일 등)은 [열, 행, 문자] 목록으로 따로 얹는다.
// 합치는 순서: 몸·옷 → 다리 → 얼굴 → 옆머리·뒷머리 → 정수리 → 앞머리 → 눈·입(표정) → 얹는 칸
// 그다음 명암(앞머리 끝·옆머리 안쪽·등 뒤 머리)과 외곽선을 자동으로 입힌다.
//
// 칸 문자
//   h 머리  s 피부  S 피부 그림자  r 볼(옅게)  R 볼(홍조)  m 입  M 입 안
//   e 눈 테두리  E 반사광  i 눈동자  I 눈동자 밝은 곳
//   c 옷  C 옷 그림자  K 옷 밝은 쪽  w 셔츠·칼라  k 넥타이·리본  p 바지·치마  P 그 그림자  b 신발  t 머리끈
//   명암 단계에서 생기는 칸: H 머리 그림자  L 머리 윤기  o 외곽선
(function (g) {
  const ZS = (g.ZS = g.ZS || {});
  const W = 28, H = 36;

  // ---------- 얼굴 (모든 인물 공통) ----------
  // 비율: 머리(정수리~턱) 6~22행, 몸 23~34행. 머리가 전체 키의 약 60%.
  const FACE = {
    14: '........ssssss',
    15: '........ssssss',
    16: '........ssssss',
    17: '........ssssss',
    18: '........ssssss',
    19: '........ssssss',
    20: '........ssssss',
    21: '........rsssss',
    22: '..........ssss',
    23: '............SS',
  };

  // 정수리 (모든 머리 모양 공통). 가장 넓은 곳 16칸.
  const CROWN = {
    6: '...........hhh',
    7: '.........hhhhh',
    8: '........hhhhhh',
    9: '.......hhhhhhh',
    10: '......hhhhhhhh',
    11: '......hhhhhhhh',
    12: '......hhhhhhhh',
    13: '......hhhhhhhh',
  };
  // 정수리 윤기 (왼쪽 위에서 빛이 온다)
  const SHINE = [[11, 7, 'L'], [12, 7, 'L'], [9, 8, 'L'], [10, 8, 'L'], [8, 9, 'L']];

  // ---------- 앞머리 ----------
  // 얼굴 열(8~13, 오른쪽은 대칭)마다 머리가 내려오는 마지막 행. 값이 큰 열이 가닥 끝.
  // swept 처럼 대칭이 아닌 것은 8~19열을 모두 적는다.
  const FRINGES = {
    tips:     { 8: 15, 9: 14, 10: 15, 11: 16, 12: 15, 13: 14 },
    straight: { 8: 16, 9: 15, 10: 15, 11: 15, 12: 15, 13: 15 },
    messy:    { 8: 15, 9: 16, 10: 14, 11: 15, 12: 16, 13: 14 },
    center:   { 8: 16, 9: 16, 10: 15, 11: 15, 12: 14, 13: 13 },
    swept:    { 8: 14, 9: 14, 10: 15, 11: 15, 12: 15, 13: 16, 14: 16, 15: 16, 16: 16, 17: 15, 18: 16, 19: 15 },
  };

  // ---------- 옆머리·뒷머리 ----------
  // side: 왼쪽 절반 행 목록. extra: 대칭이 아닌 칸.
  function rows(from, to, s) { const o = {}; for (let r = from; r <= to; r++) o[r] = s; return o; }
  const HAIRS = {
    // 짧은 머리: 위쪽·관자놀이·귀 옆에 삐친 가닥을 얹어 윤곽을 들쭉날쭉하게 (매끈한 반구는 버섯처럼 보인다)
    short: { side: { ...rows(14, 15, '......hh'), 16: '.......h', 17: '.......h' },
             extra: [[11, 5, 'h'], [12, 5, 'h'], [15, 5, 'h'], [16, 5, 'h'], [16, 4, 'h'],
                     [7, 8, 'h'], [20, 8, 'h'], [5, 12, 'h'], [5, 13, 'h'], [22, 12, 'h'], [22, 13, 'h'], [6, 14, 'h'], [21, 14, 'h']],
             texture: [[6, 12, 'H'], [21, 12, 'H']] },
    // 단발: 턱선에서 끝이 안쪽으로 말린다. 옆머리에도 결 선.
    bob:   { side: { ...rows(14, 19, '.....hhh'), 20: '......hh', 21: '.......hh' },
             texture: [[6, 15, 'H'], [6, 16, 'H'], [6, 17, 'H'], [6, 18, 'H'], [21, 15, 'H'], [21, 16, 'H'], [21, 17, 'H'], [21, 18, 'H']] },
    long:  { side: { ...rows(14, 25, '.....hhh'), 26: '......hh', 27: '......hh', 28: '.......h' } },
    // 양갈래: 머리끈(t) 아래로 2~4열에 꼬리가 내려온다
    twin:  { side: { 11: '...hh', 12: '..thh', 13: '..thh', ...rows(14, 17, '..hhh.hh'), ...rows(18, 25, '..hhh'), 26: '...hh', 27: '...h' } },
    // 포니테일: 오른쪽 뒤로 묶은 꼬리 (대칭 아님)
    pony:  { side: { ...rows(14, 17, '......hh') },
             extra: (() => {
               const o = [[21, 9, 't'], [22, 9, 't'], [21, 10, 't'], [22, 10, 't']];
               for (let r = 10; r <= 22; r++) for (let x = 22; x <= (r > 19 ? 23 : 24); x++) o.push([x, r, 'h']);
               o.push([22, 23, 'h'], [23, 23, 'h'], [23, 24, 'h']);
               return o;
             })() },
  };
  // 정수리 머리결: 가운데에서 양옆으로 흘러내리는 어두운 가닥 선 (모든 머리 모양 공통)
  const TEXTURE = [[11, 9, 'H'], [10, 10, 'H'], [10, 11, 'H'], [9, 12, 'H'], [16, 9, 'H'], [17, 10, 'H'], [17, 11, 'H'], [18, 12, 'H'], [13, 7, 'H']];
  const AHOGE = [[15, 5, 'h'], [16, 5, 'h'], [16, 4, 'h']];

  // ---------- 옷 ----------
  // top: 23~30행 왼쪽 절반. legs: 다리 색 문자 (s 맨다리, p 바지).
  const OUTFITS = {
    dress: { legs: 's', top: {
      24: '..........cwww', 25: '........Kccwck', 26: '........Kccccc', 27: '........KCCCCC',
      28: '........sccccc', 29: '.......Kcccccc', 30: '.......CCCCCCC' } },
    uniform: { legs: 's', top: {
      24: '..........cwww', 25: '........Kcccwk', 26: '........Kcccck', 27: '........KCCCCC',
      28: '........sppppp', 29: '.......pPpPpPp', 30: '.......PPPPPPP' } },
    suit: { legs: 'p', top: {
      24: '..........cwww', 25: '........Kcccwk', 26: '........Kcccck', 27: '........Kccccc',
      28: '........sCCCCC', 29: '.........ppppp', 30: '.........pPppp' } },
    hoodie: { legs: 'p', top: {
      23: '..........cc..', 24: '.........Kcccc', 25: '........Kccwcc', 26: '........Kccwcc', 27: '........Kccccc',
      28: '........sCCCCC', 29: '.........ppppp', 30: '.........pPppp' } },
    tee: { legs: 'p', top: {
      24: '..........cccc', 25: '........Kccccc', 26: '........Kccccc', 27: '........sccccc',
      28: '.........PPPPP', 29: '.........ppppp', 30: '.........pPppp' } },
  };

  // 다리: 31~34행 왼쪽 절반. x 는 다리 색으로 바뀐다.
  const LEGS = {
    stand: { 31: '...........xx.', 32: '...........xx.', 33: '...........xx.', 34: '..........bbb.' },
    step:  { 31: '..........xx..', 32: '..........xx..', 33: '..........xx..', 34: '.........bbb..' },
  };

  // ---------- 표정 ----------
  // 왼쪽 눈(8~11열)·입(12~13열)을 적고, 오른쪽은 대칭으로 붙인다. 반사광은 두 눈 모두 왼쪽 위라서 따로 얹는다.
  // 눈은 17~20행 4줄, 왼쪽 눈 8~11열(8열이 바깥쪽 눈꼬리). 오른쪽은 대칭.
  // 표정은 눈꺼풀 선의 기울기로 구분한다: 슬픔은 안쪽이 올라가고, 화남은 안쪽이 내려간다.
  const EYES = {
    base:     { 17: 'eeee', 18: '.eee', 19: '.eii', 20: '.iIi' },   // 기본: 위 속눈썹 + 눈동자
    blink:    { 18: 'e...', 19: '.eee' },                           // 편하게 감은 눈 (바깥 꼬리만 살짝 위)
    smile:    { 18: '.ee.', 19: 'e..e' },                           // 웃으며 감은 눈 ∩
    sad:      { 17: '..ee', 18: 'eeee', 19: '.eii', 20: '.iIi' },   // 안쪽 위, 바깥 아래로 처진 눈꺼풀
    angry:    { 17: 'ee..', 18: '.eee', 19: '.eii', 20: '.iIi' },   // 바깥 위, 안쪽 아래로 살짝 기운 눈꺼풀
    surprise: { 17: '.eee', 18: '.eee', 19: '.eii', 20: '.iIi' },   // 기본 눈에서 바깥 속눈썹만 빼 눈이 둥글어 보이게
  };
  // 표정은 과하지 않게: 눈꺼풀 기울기 + 눈썹 두 칸 + 입 모양 하나 정도만 바꾼다.
  // 반사광·눈동자처럼 좌우 같은 쪽에 와야 하는 칸 (뒤집어 붙이면 반대쪽으로 가서 따로 얹는다)
  const EYE_SHINE = {
    base:     [[9, 18, 'E'], [16, 18, 'E']],
    sad:      [[10, 18, 'E'], [17, 18, 'E']],                        // 눈물은 얼굴에 그리지 않는다 (과해 보임, 머리 위 이모트로 충분)
    angry:    [[9, 18, 'E'], [16, 18, 'E']],
    surprise: [[9, 18, 'E'], [16, 18, 'E']],
  };
  // 눈썹 (B: 머리색보다 진한 색). 앞머리 위에 그려서 표정 차이를 크게 만든다. 왼쪽만 적고 오른쪽은 대칭.
  const BROWS = {
    sad:      [[10, 16], [11, 15]],                    // 안쪽이 살짝 올라감
    angry:    [[10, 15], [11, 16]],                    // 안쪽이 살짝 내려감
    surprise: [[9, 15], [10, 15]],                     // 위로 올라감
  };
  // 입: 12~13열(왼쪽 절반) 21~22행
  const MOUTHS = {
    base:     { 21: '.m' },
    smile:    { 21: 'm.', 22: '.m' },   // U
    sad:      { 21: '.m' },             // 입은 기본과 같게 (눈꺼풀·눈썹만으로 시무룩함을 낸다)
    surprise: { 21: '.M' },             // 작게 벌린 입
    angry:    { 21: 'mm' },             // 꾹 다문 입
  };
  const BLUSH = [8, 9, 18, 19], BLUSH_ROW = 21;

  // ---------- 합치기 ----------
  function blank() { return Array.from({ length: H }, () => Array(W).fill('.')); }
  function stampHalf(g, rowsObj, x0 = 0, map) {
    for (const [r, s] of Object.entries(rowsObj)) {
      const y = +r;
      for (let i = 0; i < s.length; i++) {
        let c = s[i]; if (c === '.') continue;
        if (map && map[c]) c = map[c];
        const x = x0 + i;
        g[y][x] = c; g[y][W - 1 - x] = c;
      }
    }
  }
  function stampCells(g, cells) { for (const [x, y, c] of cells) if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c; }

  // ex: { step, blink, smile, sad, angry, surprise, blush }
  function build(look, ex = {}) {
    const g = blank();
    const hair = HAIRS[look.style] || HAIRS.short;
    const outfit = OUTFITS[look.outfit] || OUTFITS.tee;

    // 머리 모양별로 얹는 칸(포니테일, 삐친 가닥)은 몸보다 먼저
    if (hair.extra) stampCells(g, hair.extra);
    stampHalf(g, outfit.top);
    stampHalf(g, LEGS[ex.step ? 'step' : 'stand'], 0, { x: outfit.legs });
    stampHalf(g, FACE);
    stampHalf(g, hair.side);
    stampHalf(g, CROWN);

    // 앞머리
    const fr = FRINGES[look.fringe] || FRINGES.tips;
    const cols = Object.keys(fr).map(Number);
    const sym = Math.max(...cols) <= 13;
    for (const c of cols) for (const x of sym ? [c, W - 1 - c] : [c]) {
      const bottom = fr[c];
      for (let y = 13; y <= bottom; y++) g[y][x] = y === bottom ? 'H' : 'h';
      if (g[bottom + 1][x] === 's') g[bottom + 1][x] = 'S';
    }

    // 표정
    const eyeKey = ex.blink ? 'blink' : ex.smile ? 'smile' : ex.surprise ? 'surprise' : ex.sad ? 'sad' : ex.angry ? 'angry' : 'base';
    stampHalf(g, EYES[eyeKey], 8);
    if (EYE_SHINE[eyeKey]) stampCells(g, EYE_SHINE[eyeKey]);
    for (const [x, y] of BROWS[eyeKey] || []) { g[y][x] = 'B'; g[y][W - 1 - x] = 'B'; }
    const mouthKey = ex.surprise ? 'surprise' : ex.smile ? 'smile' : ex.sad ? 'sad' : ex.angry ? 'angry' : 'base';
    stampHalf(g, MOUTHS[mouthKey], 12);
    if (ex.blush) for (const x of BLUSH) g[BLUSH_ROW][x] = 'R';

    // 얹는 칸: 머리결 선은 머리 칸 위에만, 그다음 윤기·더듬이 머리
    for (const [x, y, c] of [...TEXTURE, ...(hair.texture || [])]) if (g[y][x] === 'h') g[y][x] = c;
    stampCells(g, SHINE);
    if (look.ahoge) stampCells(g, AHOGE);

    // 명암: 옆머리가 얼굴과 맞닿는 안쪽, 어깨 아래로 내려온 머리
    const skin = 'sSeEiIrRmMT';
    const at = (x, y) => (g[y] && g[y][x]) || '.';
    const sh = g.map((r) => r.slice());
    for (let y = 14; y < H; y++) for (let x = 0; x < W; x++) {
      if (g[y][x] !== 'h') continue;
      if (skin.includes(at(x + 1, y)) || skin.includes(at(x - 1, y))) sh[y][x] = 'H';
      else if (y >= 23) sh[y][x] = 'H';
    }
    // 외곽선: 칠한 칸 바로 옆의 빈칸
    const out = sh.map((r) => r.slice());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (sh[y][x] !== '.') continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const v = sh[y + dy] && sh[y + dy][x + dx];
        if (v && v !== '.') { out[y][x] = 'o'; break; }
      }
    }
    return out.map((r) => r.join(''));
  }

  // ---------- 색 ----------
  function palette(look, shade, mix) {
    const dark = (c, k) => mix(shade(c, -k), '#2a1d3a', k * 0.5);
    const hair = look.hair || '#5a3a2a', skin = look.skin || '#fbd9c4', cloth = look.cloth || '#3d4a7a';
    const eye = look.eye || '#8a4a3a', pants = look.pants || dark(cloth, 0.4);
    return {
      o: '#2a1830', h: hair, H: dark(hair, 0.3), L: shade(hair, 0.45), t: look.tie || '#e04a5a',
      s: skin, S: dark(skin, 0.12), r: mix(skin, '#f59aaa', 0.35), R: '#f48a9c', m: '#b4505a', M: '#8a2a3a',
      e: '#2a1838', E: '#ffffff', i: eye, I: shade(eye, 0.45), T: '#8ad0ff', B: dark(hair, 0.55),
      c: cloth, C: dark(cloth, 0.28), K: shade(cloth, 0.2), w: look.shirt || '#f4f0ec', k: look.tie || '#3a4a8a',
      p: pants, P: dark(pants, 0.25), b: '#3a2830',
    };
  }

  ZS.SPRITES = {
    W, H, build, palette,
    STYLES: Object.keys(HAIRS), FRINGES: Object.keys(FRINGES), OUTFITS: Object.keys(OUTFITS),
  };
})(globalThis);
