// 도트 그림. 외부 이미지 없이 문자 격자와 사각형으로만 그린다.
//
// - 캐릭터: sprites.js 의 손으로 찍은 부품을 합쳐서 색만 바꿔 끼운다 (팔레트 교체).
// - 장소: 바닥·벽·소품을 사각형으로 그린다. 새 장소는 PLACES 에 함수 하나를 추가하면 된다.
//   소품이 env.lights 에 광원을 넣으면 stage.js 가 그 자리만 밝게 비춘다.
// - 이모트: 작은 격자를 말풍선 안에 그린다.
// 좌표는 모두 논리 픽셀 (무대 192x112).
(function (g) {
  const ZS = (g.ZS = g.ZS || {});
  const W = 192, H = 112, WALL = 46;

  // ---------- 색 도우미 ----------
  function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function toHex(r, g2, b) { return '#' + [r, g2, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function shade(c, k) { const [r, g2, b] = hex(c); return k < 0 ? toHex(r * (1 + k), g2 * (1 + k), b * (1 + k)) : toHex(r + (255 - r) * k, g2 + (255 - g2) * k, b + (255 - b) * k); }
  function mix(a, b, t) { const x = hex(a), y = hex(b); return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }
  // 어두운 칸은 살짝 보랏빛 쪽으로 내려서 탁해 보이지 않게 한다.
  function dark(c, k) { return mix(shade(c, -k), '#2a1d3a', k * 0.5); }
  function noise(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function rect(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); }

  function grid(ctx, rows, x, y, colors) {
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      for (let i = 0; i < row.length; i++) {
        const c = colors[row[i]];
        if (c) rect(ctx, x + i, y + j, 1, 1, c);
      }
    }
  }

  // ---------- 캐릭터 ----------
  // 그림 자체는 sprites.js (손으로 찍은 부품). 여기서는 외형·표정별로 작은 캔버스에 구워 두고 그린다.
  const spriteCache = new Map();
  function sprite(look, ex) {
    const key = JSON.stringify([look, ex]);
    let c = spriteCache.get(key);
    if (c) return c;
    const S = ZS.SPRITES;
    c = document.createElement('canvas'); c.width = S.W; c.height = S.H;
    grid(c.getContext('2d'), S.build(look, ex), 0, 0, S.palette(look, shade, mix));
    if (spriteCache.size > 400) spriteCache.clear();
    spriteCache.set(key, c);
    return c;
  }

  // x 는 캐릭터 가운데, y 는 발바닥 위치. 머리 꼭대기 y 를 돌려준다.
  function drawChar(ctx, look, x, y, o = {}) {
    const S = ZS.SPRITES;
    const ex = {};
    for (const k of ['step', 'blink', 'smile', 'blush', 'sad', 'angry', 'surprise']) if (o[k]) ex[k] = 1;
    // 격자 34행이 신발, 35행이 외곽선이라 바닥에서 35칸 위가 그림 맨 위.
    const bx = Math.round(x - S.W / 2), by = Math.round(y - (S.H - 1) - (o.bob ? 1 : 0));
    ctx.globalAlpha = 0.28; rect(ctx, x - 8, y - 1, 16, 2, '#000'); rect(ctx, x - 6, y, 12, 1, '#000'); ctx.globalAlpha = 1;
    ctx.drawImage(sprite(look, ex), bx, by);
    return by + 6; // 정수리 행 (sprites.js CROWN)
  }

  // ---------- 이모트 ----------
  const EMOTES = {
    heart:    { c: '#ff5a7a', rows: ['.xx.xx.', 'xwxxxxx', 'xxxxxxx', '.xxxxx.', '..xxx..', '...x...'] },
    anger:    { c: '#ff4a4a', rows: ['xx...xx', 'x.....x', '.......', 'x.....x', 'xx...xx'] },
    sweat:    { c: '#5ab4f0', rows: ['..x....', '.xx....', 'xxxx...', 'xwxx...', '.xx....'] },
    tear:     { c: '#5ab4f0', rows: ['x...x', 'x...x', '.....', 'x...x', '.x...'] },
    exclaim:  { c: '#ff9a2a', rows: ['xx', 'xx', 'xx', 'xx', '..', 'xx'] },
    question: { c: '#4a90f0', rows: ['.xxx.', 'x...x', '...x.', '..x..', '.....', '..x..'] },
    dots:     { c: '#7a7a8a', rows: ['.......', '.......', 'x.x.x..'] },
    note:     { c: '#b060e0', rows: ['..xxx', '..x.x', '..x.x', 'xxx.x', 'xxxxx', 'xx...'] },
    blush:    { c: '#ff7a9a', rows: ['x.x.x', '.x.x.', 'x.x.x'] },
    zzz:      { c: '#7a6ab0', rows: ['xxxx', '..x.', '.x..', 'xxxx'] },
    sparkle:  { c: '#f6b820', rows: ['...x...', '...x...', '.xxwxx.', '...x...', '...x...'] },
    talk:     { c: '#2a1d2e', rows: ['x.x.x'] },
  };

  function drawEmote(ctx, id, x, y, t) {
    const e = EMOTES[id]; if (!e) return;
    const w = 11, h = 10, bx = Math.round(x - w / 2), by = Math.round(y - h - 2 - Math.abs(Math.sin(t * 6)) * 1.5);
    rect(ctx, bx + 1, by, w - 2, h, '#2a1d2e'); rect(ctx, bx, by + 1, w, h - 2, '#2a1d2e');
    rect(ctx, bx + 1, by + 1, w - 2, h - 2, '#ffffff'); rect(ctx, bx + 1, by + h - 2, w - 2, 1, '#e4dcef');
    rect(ctx, bx + 4, by + h, 3, 1, '#2a1d2e'); rect(ctx, bx + 5, by + h + 1, 1, 1, '#2a1d2e'); rect(ctx, bx + 5, by + h - 1, 1, 1, '#ffffff');
    const gw = Math.max(...e.rows.map((r) => r.length)), gh = e.rows.length;
    grid(ctx, e.rows, bx + Math.floor((w - gw) / 2), by + Math.floor((h - gh) / 2), { x: e.c, w: '#ffffff' });
  }

  function drawHeart(ctx, x, y, c) {
    grid(ctx, ['x.x', 'xxx', '.x.'], Math.round(x - 1), Math.round(y - 1), { x: c });
  }

  // ---------- 하늘·창문 ----------
  const SKY = {
    day:     ['#7cc8f8', '#d4f0ff'],
    evening: ['#e8786a', '#ffd09a'],
    night:   ['#121838', '#2c3870'],
  };

  function sky(ctx, x, y, w, h, time, t) {
    const [a, b] = SKY[time] || SKY.day;
    for (let j = 0; j < h; j++) rect(ctx, x, y + j, w, 1, mix(a, b, j / Math.max(1, h - 1)));
    if (time === 'night') {
      for (let i = 0; i < w * h / 50; i++) {
        const sx = (i * 37 + 11) % w, sy = (i * 53 + 7) % Math.max(1, h - 4);
        if (((i * 7 + Math.floor(t * 2)) % 6) !== 0) rect(ctx, x + sx, y + sy, 1, 1, i % 3 ? '#fdf6c8' : '#a8b8ff');
      }
      if (w > 30) { rect(ctx, x + w - 13, y + 3, 6, 6, '#fdf6c8'); rect(ctx, x + w - 10, y + 3, 3, 3, mix(a, b, 0.1)); }
    } else if (time === 'day' && w > 30) {
      rect(ctx, x + 6, y + 6, 14, 3, '#ffffff'); rect(ctx, x + 9, y + 4, 7, 2, '#ffffff'); rect(ctx, x + 6, y + 9, 14, 1, '#e4f2ff');
    }
  }

  function windowFrame(ctx, x, y, w, h, env) {
    rect(ctx, x - 2, y - 2, w + 4, h + 4, '#5a3c2a');
    rect(ctx, x - 1, y - 1, w + 2, h + 2, '#7a5238');
    sky(ctx, x, y, w, h, env.time, env.t);
    rect(ctx, x + (w >> 1) - 1, y, 2, h, '#7a5238');
    rect(ctx, x, y + (h >> 1) - 1, w, 2, '#7a5238');
    ctx.globalAlpha = 0.25; rect(ctx, x + 2, y + 2, 3, h - 4, '#ffffff'); ctx.globalAlpha = 1;
    rect(ctx, x - 3, y + h + 2, w + 6, 2, '#8a6446'); rect(ctx, x - 3, y + h + 4, w + 6, 1, '#4a3022');
    env.windows.push([x, y, w, h]);
    // 낮에는 창으로 빛이 들어오고, 밤에는 창이 어둡다.
    if (env.time === 'day') env.lights.push({ x: x + w / 2, y: y + h + 14, r: w * 0.9, c: '#fff4d8', a: 0.18 });
    if (env.time === 'evening') env.lights.push({ x: x + w / 2, y: y + h + 14, r: w * 0.8, c: '#ffb070', a: 0.2 });
  }

  // ---------- 바닥·벽 ----------
  function wall(ctx, c, stripe) {
    rect(ctx, 0, 0, W, WALL, c);
    if (stripe) for (let i = 0; i < W; i += 8) rect(ctx, i, 0, 4, WALL, shade(c, -0.035));
    for (let i = 0; i < W; i++) if (noise(i, 3) > 0.9) rect(ctx, i, (noise(i, 9) * (WALL - 6)) | 0, 1, 1, shade(c, -0.06));
    rect(ctx, 0, WALL - 5, W, 5, dark(c, 0.3));
    rect(ctx, 0, WALL - 5, W, 1, shade(c, 0.1));
    rect(ctx, 0, WALL - 1, W, 1, dark(c, 0.5));
  }
  // 나무 바닥: 판자마다 길이·색이 조금씩 다르고, 윗선은 밝고 이음매는 어둡다.
  function floorWood(ctx, c) {
    const PH = 6;
    for (let y = WALL, row = 0; y < H; y += PH, row++) {
      let x = -((row * 13) % 24);
      let k = 0;
      while (x < W) {
        const len = 22 + ((noise(row, k) * 18) | 0);
        const tone = (noise(k, row) - 0.5) * 0.12;
        const pc = tone < 0 ? shade(c, tone) : shade(c, tone);
        rect(ctx, x, y, len, PH, pc);
        rect(ctx, x, y, len, 1, shade(pc, 0.12));
        rect(ctx, x + len - 1, y + 1, 1, PH - 1, dark(c, 0.3));
        if (noise(row * 7, k) > 0.6) rect(ctx, x + ((len * noise(k, 4)) | 0), y + 3, 3, 1, dark(pc, 0.12)); // 옹이
        x += len; k++;
      }
      rect(ctx, 0, y + PH - 1, W, 1, dark(c, 0.35));
    }
  }
  function floorTile(ctx, a, b) {
    for (let y = WALL; y < H; y += 8) for (let x = 0; x < W; x += 8) {
      const c = ((x + y) / 8) % 2 ? a : b;
      rect(ctx, x, y, 8, 8, c); rect(ctx, x, y, 8, 1, shade(c, 0.1)); rect(ctx, x, y + 7, 8, 1, dark(c, 0.15));
    }
  }
  function floorGrass(ctx, c) {
    rect(ctx, 0, WALL, W, H - WALL, c);
    for (let i = 0; i < 260; i++) {
      const x = (noise(i, 1) * W) | 0, y = WALL + 2 + ((noise(i, 2) * (H - WALL - 3)) | 0);
      const v = noise(i, 3);
      if (v < 0.45) { rect(ctx, x, y, 1, 2, dark(c, 0.18)); rect(ctx, x + 1, y - 1, 1, 2, dark(c, 0.12)); }
      else if (v < 0.85) rect(ctx, x, y, 2, 1, shade(c, 0.12));
      else if (v < 0.93) { rect(ctx, x, y, 1, 1, '#fff6c8'); rect(ctx, x + 1, y, 1, 1, '#f8d050'); }
      else rect(ctx, x, y, 1, 1, '#f0a0c0');
    }
  }
  function rug(ctx, x, y, w, h, c) {
    rect(ctx, x, y, w, h, dark(c, 0.3)); rect(ctx, x + 1, y + 1, w - 2, h - 2, c);
    rect(ctx, x + 4, y + 4, w - 8, h - 8, shade(c, 0.12));
    for (let i = x + 6; i < x + w - 6; i += 6) rect(ctx, i, y + h / 2, 2, 1, dark(c, 0.15));
  }

  // ---------- 소품 ----------
  const P = {
    shelf(ctx, x, y) {
      rect(ctx, x, y, 22, 34, '#5a3c2a'); rect(ctx, x + 1, y, 20, 1, '#7a5238'); rect(ctx, x + 2, y + 2, 18, 30, '#2e1f18');
      const books = ['#c0504d', '#4f81bd', '#9bbb59', '#f2c14e', '#8064a2', '#4bacc6'];
      for (let r = 0; r < 3; r++) {
        rect(ctx, x + 2, y + 11 + r * 10, 18, 1, '#6b4a33');
        for (let i = 0; i < 6; i++) { const bh = 7 - ((i + r) % 3), bc = books[(i + r * 2) % 6]; rect(ctx, x + 3 + i * 3, y + 11 + r * 10 - bh, 2, bh, bc); rect(ctx, x + 3 + i * 3, y + 11 + r * 10 - bh, 1, bh, shade(bc, 0.2)); }
      }
    },
    plant(ctx, x, y) {
      rect(ctx, x + 2, y + 10, 8, 8, '#b5643c'); rect(ctx, x + 1, y + 10, 10, 2, '#d08050'); rect(ctx, x + 2, y + 16, 8, 2, '#8a4a2a');
      rect(ctx, x + 3, y + 2, 6, 8, '#3f8f4a'); rect(ctx, x, y + 5, 4, 4, '#4fa85a'); rect(ctx, x + 8, y + 4, 4, 4, '#4fa85a'); rect(ctx, x + 4, y, 4, 3, '#6cc477');
      rect(ctx, x + 1, y + 5, 1, 1, '#8ad88a'); rect(ctx, x + 9, y + 4, 1, 1, '#8ad88a');
    },
    sofa(ctx, x, y, c = '#7a5c9e') {
      rect(ctx, x, y, 44, 10, dark(c, 0.15)); rect(ctx, x, y, 44, 1, shade(c, 0.15)); rect(ctx, x, y + 8, 44, 10, c); rect(ctx, x, y + 8, 44, 1, shade(c, 0.2));
      rect(ctx, x + 21, y + 9, 1, 8, dark(c, 0.2));
      rect(ctx, x - 3, y + 5, 5, 14, dark(c, 0.3)); rect(ctx, x + 42, y + 5, 5, 14, dark(c, 0.3));
      rect(ctx, x + 2, y + 17, 3, 3, '#3a2b2b'); rect(ctx, x + 39, y + 17, 3, 3, '#3a2b2b');
    },
    bed(ctx, x, y) {
      rect(ctx, x, y, 6, 26, '#5a3c2a'); rect(ctx, x + 1, y, 4, 1, '#7a5238'); rect(ctx, x + 6, y + 10, 46, 14, '#f4f1ea');
      rect(ctx, x + 18, y + 9, 34, 15, '#5b8bd4'); rect(ctx, x + 18, y + 9, 34, 2, '#7aa6e8'); rect(ctx, x + 18, y + 20, 34, 4, '#4a74b8');
      rect(ctx, x + 7, y + 11, 10, 6, '#ffffff'); rect(ctx, x + 7, y + 16, 10, 1, '#d8d4cc');
      rect(ctx, x + 6, y + 24, 46, 3, '#5a3c2a'); rect(ctx, x + 50, y + 14, 4, 13, '#5a3c2a');
    },
    lamp(ctx, x, y, env) {
      const on = env.time !== 'day';
      rect(ctx, x + 3, y + 6, 2, 16, '#3a2b2b'); rect(ctx, x, y + 21, 8, 2, '#3a2b2b');
      rect(ctx, x, y, 8, 7, on ? '#ffe9a8' : '#e8d8b0'); rect(ctx, x + 1, y + 6, 6, 1, '#c8a870'); rect(ctx, x, y, 8, 1, '#fff6d8');
      if (on) env.lights.push({ x: x + 4, y: y + 5, r: 34, c: '#ffc070', a: 0.4 });
    },
    candle(ctx, x, y, env) {
      rect(ctx, x, y, 2, 3, '#f4ecd8'); rect(ctx, x, y - 1, 2, 1, '#ffd060'); rect(ctx, x + 1, y - 2, 1, 1, '#fff0a0');
      env.lights.push({ x: x + 1, y: y - 1, r: 22, c: '#ffb050', a: 0.45, flicker: 1 });
    },
    board(ctx, x, y) {
      rect(ctx, x - 2, y - 2, 70, 26, '#8a6446'); rect(ctx, x, y, 66, 22, '#2f5a43');
      rect(ctx, x + 6, y + 6, 20, 1, '#e8e8e0'); rect(ctx, x + 6, y + 10, 30, 1, '#e8e8e0'); rect(ctx, x + 6, y + 14, 14, 1, '#e8e8e0');
      rect(ctx, x + 2, y + 22, 64, 2, '#c8b89a');
    },
    desk(ctx, x, y, env) {
      rect(ctx, x, y, 22, 4, '#b08355'); rect(ctx, x, y, 22, 1, '#d0a070'); rect(ctx, x + 1, y + 4, 2, 8, '#6a4628'); rect(ctx, x + 19, y + 4, 2, 8, '#6a4628');
      rect(ctx, x + 4, y + 5, 14, 4, '#8a6040');
      if (env) { rect(ctx, x + 4, y - 2, 6, 2, '#f4f1ea'); }
    },
    table(ctx, x, y, env) {
      // 촛불이 있는 나무 탁자
      rect(ctx, x, y, 30, 8, '#7a4e30'); rect(ctx, x, y, 30, 1, '#a06a42'); rect(ctx, x, y + 7, 30, 1, '#4a2e1c');
      rect(ctx, x + 2, y + 8, 2, 7, '#4a2e1c'); rect(ctx, x + 26, y + 8, 2, 7, '#4a2e1c');
      P.cup(ctx, x + 18, y + 2); P.candle(ctx, x + 6, y + 2, env);
    },
    officeDesk(ctx, x, y, env) {
      rect(ctx, x, y + 8, 30, 3, '#c8c8d0'); rect(ctx, x, y + 8, 30, 1, '#e4e4ec'); rect(ctx, x + 2, y + 11, 2, 10, '#8a8a98'); rect(ctx, x + 26, y + 11, 2, 10, '#8a8a98');
      rect(ctx, x + 8, y - 4, 14, 10, '#2b2b35'); rect(ctx, x + 9, y - 3, 12, 8, '#4fa3e0'); rect(ctx, x + 10, y - 2, 5, 1, '#9ad0f8'); rect(ctx, x + 14, y + 6, 2, 2, '#2b2b35');
      env.lights.push({ x: x + 15, y: y + 1, r: 18, c: '#80c0ff', a: 0.3 });
    },
    counter(ctx, x, y, w, c = '#7a5634') {
      rect(ctx, x, y, w, 4, shade(c, 0.25)); rect(ctx, x, y, w, 1, shade(c, 0.4)); rect(ctx, x, y + 4, w, 14, c);
      for (let i = 4; i < w; i += 12) { rect(ctx, x + i, y + 6, 8, 10, dark(c, 0.15)); rect(ctx, x + i, y + 6, 8, 1, dark(c, 0.3)); }
    },
    cup(ctx, x, y) { rect(ctx, x, y, 4, 4, '#ffffff'); rect(ctx, x + 4, y + 1, 1, 2, '#ffffff'); rect(ctx, x, y, 4, 1, '#8a5a3a'); rect(ctx, x, y + 3, 4, 1, '#d8d0c8'); },
    bottle(ctx, x, y, c) { rect(ctx, x + 1, y, 1, 3, c); rect(ctx, x, y + 3, 3, 7, c); rect(ctx, x, y + 5, 3, 2, '#f4f1ea'); rect(ctx, x, y + 3, 1, 7, shade(c, 0.3)); },
    pendant(ctx, x, y, env) {
      rect(ctx, x + 2, 0, 1, y, '#2a1d2e'); rect(ctx, x, y, 5, 3, '#3a2b2b'); rect(ctx, x + 1, y + 3, 3, 1, '#ffe08a');
      env.lights.push({ x: x + 2, y: y + 6, r: 30, c: '#ffc070', a: 0.38 });
    },
    tree(ctx, x, y) {
      rect(ctx, x + 6, y + 18, 5, 14, '#5a3c2a'); rect(ctx, x + 6, y + 18, 1, 14, '#7a5238');
      rect(ctx, x, y + 6, 18, 14, '#3a8446'); rect(ctx, x + 3, y, 12, 8, '#4a9e56'); rect(ctx, x + 2, y + 16, 14, 4, '#2e6e3a');
      rect(ctx, x + 5, y + 2, 4, 2, '#6cc477'); rect(ctx, x + 2, y + 8, 3, 2, '#5cb468'); rect(ctx, x + 12, y + 10, 3, 2, '#2e6e3a');
    },
    bench(ctx, x, y) {
      rect(ctx, x, y, 30, 3, '#a8743f'); rect(ctx, x, y, 30, 1, '#c8945f'); rect(ctx, x, y + 5, 30, 3, '#a8743f'); rect(ctx, x + 2, y + 8, 2, 6, '#3a2b2b'); rect(ctx, x + 26, y + 8, 2, 6, '#3a2b2b');
    },
    streetLamp(ctx, x, y, env) {
      const on = env.time !== 'day';
      rect(ctx, x + 2, y + 6, 2, 40, '#3a3a48'); rect(ctx, x - 1, y, 8, 6, '#3a3a48'); rect(ctx, x, y + 2, 6, 3, on ? '#ffe9a8' : '#c8c8b0');
      if (on) env.lights.push({ x: x + 3, y: y + 30, r: 40, c: '#ffd080', a: 0.42 });
    },
    building(ctx, x, y, w, h, c, lit) {
      rect(ctx, x, y, w, h, c); rect(ctx, x, y, w, 1, shade(c, 0.15)); rect(ctx, x + w - 2, y, 2, h, dark(c, 0.2));
      for (let j = y + 4; j < y + h - 4; j += 7) for (let i = x + 3; i < x + w - 3; i += 6) rect(ctx, i, j, 3, 4, lit && ((i * 7 + j * 3) % 5) ? '#ffe39a' : shade(c, 0.2));
    },
    pillar(ctx, x, y, h) { rect(ctx, x, y, 8, h, '#a8322a'); rect(ctx, x + 1, y, 2, h, '#d0503f'); rect(ctx, x + 6, y, 2, h, '#7a2420'); rect(ctx, x - 2, y + h - 3, 12, 3, '#5a3c2a'); },
    lantern(ctx, x, y, env) {
      rect(ctx, x + 2, y - 3, 1, 3, '#2a1d2e'); rect(ctx, x, y, 5, 7, '#d04030'); rect(ctx, x + 1, y + 1, 3, 5, '#ff8050'); rect(ctx, x, y + 7, 5, 1, '#5a2a20');
      if (env.time !== 'day') env.lights.push({ x: x + 2, y: y + 4, r: 26, c: '#ff9050', a: 0.4 });
    },
    throne(ctx, x, y) {
      rect(ctx, x, y, 26, 6, '#8a2a24'); rect(ctx, x + 2, y - 20, 22, 22, '#c9a227'); rect(ctx, x + 2, y - 20, 22, 1, '#f0d060'); rect(ctx, x + 5, y - 17, 16, 16, '#8a2a24');
      rect(ctx, x - 6, y + 6, 38, 4, '#c9a227'); rect(ctx, x - 6, y + 6, 38, 1, '#f0d060');
    },
    screen(ctx, x, y) {
      for (let i = 0; i < 4; i++) { rect(ctx, x + i * 14, y, 13, 30, '#e9dcc0'); rect(ctx, x + i * 14, y, 13, 2, '#5a3c2a'); rect(ctx, x + i * 14, y + 28, 13, 2, '#5a3c2a'); rect(ctx, x + i * 14 + 3, y + 10 + (i % 2) * 4, 7, 6, '#3f6f5a'); }
    },
    fountain(ctx, x, y, t) {
      rect(ctx, x, y + 10, 36, 8, '#a8a8b8'); rect(ctx, x, y + 10, 36, 1, '#c8c8d8'); rect(ctx, x + 3, y + 11, 30, 3, '#5aa8e0');
      rect(ctx, x + 15, y, 6, 12, '#a8a8b8');
      const k = Math.floor(t * 6) % 3;
      rect(ctx, x + 17, y - 6 + k, 2, 6, '#8fd3ff'); rect(ctx, x + 12 - k, y - 2, 2, 2, '#8fd3ff'); rect(ctx, x + 22 + k, y - 2, 2, 2, '#8fd3ff');
    },
    tomb(ctx, x, y) {
      rect(ctx, x, y + 2, 10, 12, '#8a8a9a'); rect(ctx, x + 1, y, 8, 2, '#8a8a9a'); rect(ctx, x + 1, y + 1, 7, 1, '#b0b0c0'); rect(ctx, x + 1, y + 2, 2, 12, '#a8a8b8');
      rect(ctx, x + 8, y + 2, 2, 12, '#6a6a7a'); rect(ctx, x + 3, y + 5, 4, 1, '#5a5a6a'); rect(ctx, x + 3, y + 7, 4, 1, '#5a5a6a');
      rect(ctx, x - 1, y + 13, 12, 2, '#2e3e30'); rect(ctx, x + 1, y + 12, 2, 1, '#5a8a50');
    },
  };

  // ---------- 장소 ----------
  // 각 함수는 배경과 소품을 그린다. env: { time, weather, t, windows[], lights[] }
  // indoor 가 false 면 날씨 파티클이 화면 전체에 내린다.
  const PLACES = {
    room: { indoor: true, draw(ctx, env) {
      wall(ctx, '#e6d2b8', true); floorWood(ctx, '#b4844e'); rug(ctx, 34, 70, 124, 32, '#b85a62');
      windowFrame(ctx, 76, 8, 40, 26, env);
      P.shelf(ctx, 10, 12); P.plant(ctx, 166, 30); P.sofa(ctx, 128, 46); P.lamp(ctx, 36, 25, env);
    } },
    bedroom: { indoor: true, draw(ctx, env) {
      wall(ctx, '#d4dcee', true); floorWood(ctx, '#b88c5e'); rug(ctx, 24, 76, 80, 24, '#7a8ac8');
      windowFrame(ctx, 20, 8, 34, 24, env);
      P.bed(ctx, 120, 40); P.lamp(ctx, 104, 38, env); P.plant(ctx, 70, 30);
    } },
    classroom: { indoor: true, draw(ctx, env) {
      wall(ctx, '#e6e2c8', false); floorWood(ctx, '#c4996a');
      P.board(ctx, 62, 10); windowFrame(ctx, 8, 8, 30, 26, env); windowFrame(ctx, 156, 8, 30, 26, env);
      P.desk(ctx, 14, 60, env); P.desk(ctx, 156, 60, env); P.desk(ctx, 14, 94); P.desk(ctx, 156, 94);
    } },
    cafe: { indoor: true, draw(ctx, env) {
      wall(ctx, '#5a3e2e', false); floorWood(ctx, '#8a5e3a');
      windowFrame(ctx, 12, 8, 48, 26, env);
      rect(ctx, 120, 8, 56, 20, '#2b1e18'); for (let i = 0; i < 4; i++) rect(ctx, 124 + i * 13, 12, 9, 2, '#e8d8b0');
      P.counter(ctx, 112, 40, 72, '#8a5a3a'); P.cup(ctx, 124, 36); P.cup(ctx, 140, 36);
      P.pendant(ctx, 126, 30, env); P.pendant(ctx, 160, 30, env);
      P.table(ctx, 14, 62, env); P.plant(ctx, 72, 30);
    } },
    office: { indoor: true, draw(ctx, env) {
      wall(ctx, '#d4d9e0', false); floorTile(ctx, '#9aa4b0', '#a6b0bc');
      windowFrame(ctx, 50, 6, 92, 30, env);
      P.officeDesk(ctx, 8, 48, env); P.officeDesk(ctx, 154, 48, env); P.plant(ctx, 176, 30);
    } },
    bar: { indoor: true, draw(ctx, env) {
      wall(ctx, '#2e2238', false); floorWood(ctx, '#5a3e2e');
      rect(ctx, 10, 8, 172, 2, '#6b4a33'); rect(ctx, 10, 22, 172, 2, '#6b4a33');
      const cs = ['#3f8f4a', '#c0504d', '#f2c14e', '#4f81bd', '#8a5a3a'];
      for (let i = 0; i < 22; i++) P.bottle(ctx, 14 + i * 8, 12 + (i % 2), cs[i % 5]);
      P.counter(ctx, 0, 40, 192, '#4a2e22');
      for (let i = 0; i < 4; i++) P.pendant(ctx, 20 + i * 48, 26, env);
      env.dark = 0.35;
    } },
    street: { indoor: false, draw(ctx, env) {
      sky(ctx, 0, 0, W, WALL, env.time, env.t);
      const lit = env.time !== 'day';
      P.building(ctx, 0, 10, 40, 36, '#5a6278', lit); P.building(ctx, 44, 2, 34, 44, '#6a5a70', lit);
      P.building(ctx, 82, 14, 46, 32, '#4e5a6a', lit); P.building(ctx, 132, 6, 60, 40, '#5e5468', lit);
      rect(ctx, 0, WALL, W, 10, '#8a8a92'); for (let x = 0; x < W; x += 12) rect(ctx, x, WALL, 1, 10, '#76767e'); rect(ctx, 0, WALL + 10, W, 1, '#4a4a52');
      rect(ctx, 0, WALL + 11, W, H - WALL - 11, '#55555f');
      for (let x = 4; x < W; x += 24) rect(ctx, x, 84, 12, 2, '#e8e8e0');
      P.streetLamp(ctx, 30, 10, env); P.streetLamp(ctx, 150, 10, env);
    } },
    park: { indoor: false, draw(ctx, env) {
      sky(ctx, 0, 0, W, WALL, env.time, env.t);
      rect(ctx, 0, WALL - 8, W, 8, '#2e6e3a');
      floorGrass(ctx, '#58a656'); rect(ctx, 0, 80, W, 10, '#d8c08a'); rect(ctx, 0, 80, W, 1, '#c0a874');
      P.tree(ctx, 6, 14); P.tree(ctx, 166, 12); P.bench(ctx, 30, 62); P.fountain(ctx, 120, 48, env.t);
      P.streetLamp(ctx, 90, 4, env);
    } },
    forest: { indoor: false, draw(ctx, env) {
      sky(ctx, 0, 0, W, WALL, env.time, env.t);
      floorGrass(ctx, '#4a964e');
      for (let i = 0; i < 7; i++) P.tree(ctx, -6 + i * 30, 4 + (i % 2) * 6);
      rect(ctx, 0, 80, W, 10, '#9a7a4e'); rect(ctx, 0, 80, W, 1, '#b8946a');
    } },
    graveyard: { indoor: false, draw(ctx, env) {
      sky(ctx, 0, 0, W, WALL, env.time, env.t);
      rect(ctx, 0, WALL - 10, W, 10, '#34443a');
      for (let i = 0; i < W; i += 7) rect(ctx, i, WALL - 14, 2, 8, '#2a2a34'); rect(ctx, 0, WALL - 12, W, 1, '#2a2a34'); // 철책
      floorGrass(ctx, '#4a6648');
      rect(ctx, 168, 10, 4, 40, '#3e3030'); rect(ctx, 160, 16, 10, 2, '#3e3030'); rect(ctx, 170, 22, 12, 2, '#3e3030'); rect(ctx, 158, 12, 2, 6, '#3e3030');
      for (const [x, y] of [[14, 50], [40, 56], [70, 48], [98, 54], [128, 50], [150, 58], [24, 74], [176, 70]]) P.tomb(ctx, x, y);
      rect(ctx, 112, 30, 2, 18, '#a8a8b4'); rect(ctx, 108, 34, 10, 2, '#a8a8b4');
      P.candle(ctx, 101, 66, env);
      env.dark = env.time === 'day' ? 0.12 : 0;
    } },
    palace: { indoor: true, draw(ctx, env) {
      wall(ctx, '#e8d8a8', false); floorTile(ctx, '#b89a6a', '#a88a5a');
      rect(ctx, 0, 0, W, 6, '#3f6f5a'); for (let i = 0; i < W; i += 6) rect(ctx, i, 6, 4, 3, '#b23a2e');
      P.screen(ctx, 68, 10); P.throne(ctx, 83, 40);
      P.pillar(ctx, 18, 6, 44); P.pillar(ctx, 166, 6, 44);
      windowFrame(ctx, 36, 12, 22, 22, env); windowFrame(ctx, 134, 12, 22, 22, env);
      P.lantern(ctx, 8, 30, env); P.lantern(ctx, 178, 30, env);
    } },
  };

  function drawPlace(ctx, id, env) {
    env.windows = []; env.lights = []; env.dark = 0;
    (PLACES[id] || PLACES.room).draw(ctx, env);
    return (PLACES[id] || PLACES.room).indoor;
  }

  ZS.ART = { W, H, WALL, shade, mix, rect, grid, drawChar, drawEmote, drawHeart, drawPlace, PLACES, EMOTES, sky };
})(globalThis);
