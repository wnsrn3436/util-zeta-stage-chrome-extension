// 프로필 사진에서 머리색·옷색·머리 길이를 추정한다. 순수 함수 (캔버스 픽셀만 받는다).
//
// 머리색: 네 모서리 색(배경)과 피부색 범위를 빼고, 사진 위쪽 55% 에서 가장 큰 색 덩어리.
//         덩어리는 색상(hue) 15도 · 채도 · 밝기 칸으로 묶고, 위쪽 줄일수록 가중치를 더 준다.
//         남는 픽셀이 너무 적으면(흰 머리 + 흰 배경처럼 배경과 머리를 구분할 수 없을 때) 위쪽 줄의 대표색으로 돌아간다.
// 옷색:   같은 방식으로 아래쪽 30%.
// 머리 길이: 얼굴 옆(왼쪽·오른쪽 끝 1/4, 위에서 1/3 아래부터)에 머리색과 같은 색상이 얼마나 있는지.
//         기준값은 여성 아바타 4장(27~91%)으로 정했고, 남성 표본으로는 아직 확인하지 못했다.
(function (g) {
  const ZS = (g.ZS = g.ZS || {});

  function hsv(r, gg, b) {
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h *= 60; if (h < 0) h += 360;
    return [h, mx ? d / mx : 0, mx / 255];
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  // 피부: 밝은 살구빛. 제타 아바타는 피부가 아주 하얗고 채도가 낮아서(0.04 안팎) 아래쪽 채도를 낮게 잡는다.
  // 분홍빛 피부(색상 335도 이상)는 채도 0.14 까지만 — 그 이상은 분홍 머리일 가능성이 크다.
  function isSkin([h, s, v]) {
    if (v < 0.7) return false;
    if (s < 0.04) return v >= 0.82 && v <= 0.97; // 아주 하얀(푸르스름한) 피부. 순백은 배경·반사광으로 본다.
    return (h <= 50 && s <= 0.5) || (h >= 335 && s <= 0.14);
  }

  function cluster(pixels, weight) {
    const bins = new Map();
    for (const p of pixels) {
      const [h, s, v] = hsv(...p.c);
      const key = s < 0.15 ? 'g' + Math.floor(v * 6) : Math.floor(h / 15) + ':' + Math.floor(s * 3) + ':' + Math.floor(v * 4);
      const b = bins.get(key) || { w: 0, n: 0, list: [] };
      const w = weight(p); b.w += w; b.n++; b.list.push(p.c); bins.set(key, b);
    }
    let best = null; for (const b of bins.values()) if (!best || b.w > best.w) best = b;
    if (!best) return null;
    // 덩어리의 중앙값 (밝기 순으로 가운데)
    best.list.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    return { color: best.list[best.list.length >> 1], n: best.n };
  }

  // data: RGBA 배열 (N x N). 프로필 사진이 없는 회색 기본 실루엣이면 null.
  function avatarLook(data, N) {
    const px = (x, y) => { const i = (y * N + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
    // 기본 실루엣(프로필 사진 없음): 색 가짓수가 아주 적은 평평한 그림
    const kinds = new Set();
    for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 2) { const c = px(x, y); kinds.add((c[0] >> 4) + ',' + (c[1] >> 4) + ',' + (c[2] >> 4)); }
    if (kinds.size < 14) return null;
    // 배경: 네 모서리 4x4 의 평균색들 (얼굴을 못 찾았을 때와 옷색에서만 쓴다)
    const k = Math.max(2, N >> 4), bg = [];
    for (const [cx, cy] of [[0, 0], [N - k, 0], [0, N - k], [N - k, N - k]]) {
      let s = [0, 0, 0]; for (let y = cy; y < cy + k; y++) for (let x = cx; x < cx + k; x++) { const c = px(x, y); s = s.map((v, i) => v + c[i]); }
      bg.push(s.map((v) => v / (k * k)));
    }
    const isBg = (c) => bg.some((b) => dist(b, c) < 42);

    // 피부 지도와 얼굴 가운데 높이 (위쪽 70% 의 피부 픽셀 높이 중앙값)
    const skin = new Uint8Array(N * N), ys = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (isSkin(hsv(...px(x, y)))) { skin[y * N + x] = 1; if (y < N * 0.7) ys.push(y); }
    ys.sort((a, b) => a - b);
    const faceY = ys.length > N * N * 0.015 ? ys[ys.length >> 1] : null;

    // 머리색: 얼굴 위쪽 절반에서 피부와 2칸 안에 맞닿은 피부 아닌 픽셀.
    // 앞머리·옆머리는 이마와 볼에 바로 붙어 있고, 모자는 앞머리에 가려 피부에 닿지 않고, 옷깃은 얼굴 아래라 빠진다.
    // 배경색과 머리색이 같아도(검은 머리 + 어두운 배경) 상관없다.
    let hair = null, region = [];
    if (faceY != null) {
      const near = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < N && yy < N && skin[yy * N + xx]) return true; } return false; };
      for (let y = 0; y <= faceY; y++) for (let x = 0; x < N; x++) {
        if (skin[y * N + x] || !near(x, y)) continue;
        region.push({ c: px(x, y), y });
      }
      // 눈썹·속눈썹 같은 작은 진한 점도 섞이지만, 머리 덩어리보다 작아서 가장 큰 덩어리로 뽑히지 않는다
      if (region.length > 15) hair = cluster(region, () => 1).color;
    }
    if (!hair) {
      // 얼굴을 못 찾으면: 배경을 빼고 사진 위쪽 55% 에서 가장 큰 덩어리 (위쪽일수록 무겁게)
      const top = [];
      for (let y = 0; y < N * 0.55; y++) for (let x = 0; x < N; x++) { const c = px(x, y); if (!isBg(c) && !skin[y * N + x]) top.push({ c, y }); }
      const r = top.length > N * N * 0.55 * 0.08 ? cluster(top, (p) => 1.6 - p.y / (N * 0.55)) : null;
      hair = r ? r.color : cluster([...Array(N * 4)].map((_, i) => ({ c: px(i % N, Math.floor(i / N)), y: 0 })), () => 1).color;
    }
    // 옷: 아래쪽 30% 에서 배경·피부·머리색을 뺀 가장 큰 덩어리 (흘러내린 긴 머리를 옷으로 잡지 않게)
    const hairHsv = hsv(...hair);
    const hairLike = (c) => dist(c, hair) < 60 || (hairHsv[1] > 0.2 && Math.abs(hsv(...c)[0] - hairHsv[0]) < 15 && hsv(...c)[1] > 0.2);
    const bottom = [];
    for (let y = Math.floor(N * 0.7); y < N; y++) for (let x = 0; x < N; x++) {
      const c = px(x, y);
      if (isBg(c) || isSkin(hsv(...c)) || hairLike(c)) continue;
      bottom.push({ c, y });
    }
    const cl = cluster(bottom, () => 1);
    const cloth = cl ? cl.color : px(N >> 1, N - 2);

    // 머리 길이
    const hh = hsv(...hair);
    const like = (c) => {
      const p = hsv(...c);
      if (hh[1] < 0.2) return p[1] < 0.2 && Math.abs(p[2] - hh[2]) < 0.2;
      const dh = Math.min(Math.abs(p[0] - hh[0]), 360 - Math.abs(p[0] - hh[0]));
      return dh < 20 && p[1] > hh[1] * 0.5;
    };
    let hairLength = null, sideRatio = null;
    const hairIsBg = bg.filter((b) => dist(b, hair) < 45).length >= 2;
    if (!hairIsBg) {
      let side = 0, n = 0; const w = Math.round(N / 4);
      for (let y = Math.round(N / 3); y < N - 1; y++) for (let x = 0; x < N; x++) {
        if (x >= w && x < N - w) continue;
        side += like(px(x, y)); n++;
      }
      sideRatio = side / n;
      // 기준값: 아바타 4장(긴 머리 0.22·0.24, 단발 0.11~0.19, 짧게 묶은 머리 0.01)에 맞춘 값.
      // 같은 사진도 페이지(바깥/iframe)에 따라 0.11과 0.19 로 흔들려서 경계를 긴 머리 쪽에 붙였다.
      hairLength = sideRatio > 0.21 ? 'long' : sideRatio > 0.07 ? 'mid' : 'short';
    }
    // 흰 배경 + 흰 머리: 밝은 부분은 배경으로 빠지고 그림자(회색)만 남는다. 흰색 쪽으로 되돌린다.
    const [, hs, hv] = hsv(...hair);
    if (hs < 0.15 && hv < 0.75 && bg.some((b) => hsv(...b)[2] > 0.88 && hsv(...b)[1] < 0.1)) hair = hair.map((v) => v + (255 - v) * 0.55);
    return { hair: toHex(hair), cloth: toHex(cloth), hairLength, sideRatio, faceY, regionN: region.length };
  }

  // 제타 아바타 주소는 ?w=48 썸네일이라 크게 받아서 분석한다.
  function bigAvatarUrl(url) { return url.replace(/([?&])w=\d+/, '$1w=256'); }

  ZS.avatarLook = avatarLook;
  ZS.bigAvatarUrl = bigAvatarUrl;
})(globalThis);
