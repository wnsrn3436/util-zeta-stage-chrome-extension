// 도트 무대. analyzer.js 가 만든 이벤트를 받아 인물을 움직이고 효과를 띄운다.
// 유저가 조종하는 부분은 없다. 채팅에서 일어난 일만 보여준다.
//
// 그리는 순서: 배경 → 인물 → 날씨 → 조명(어둠 + 광원) → 이모트·이름표 → 장소 칩
(function (g) {
  const ZS = (g.ZS = g.ZS || {});
  const A = () => ZS.ART;
  const FLOOR_Y = 100;           // 인물 발바닥 높이
  const BEAT = 1.6;              // 메시지 하나를 보여주는 기본 시간 (초)

  // 시간대·실내외별 어둠 정도와 색. 광원이 있는 곳만 이 어둠이 걷힌다.
  const AMBIENT = {
    day:     { in: [0.10, '#3a2a20'], out: [0.0, '#000000'] },
    evening: { in: [0.30, '#3a1e40'], out: [0.25, '#4a2040'] },
    night:   { in: [0.55, '#0c0e2a'], out: [0.6, '#0a0e2e'] },
  };

  // 이름에서 고정된 외형을 만든다. 같은 인물은 언제나 같은 모습.
  const HAIRS = ['#3a2a3a', '#5a3a2a', '#8a5a34', '#d8b070', '#e8e0d8', '#6a7ab0', '#b85050', '#4a4a5a', '#e890a8'];
  const CLOTHES = ['#3d4a7a', '#7a3d4a', '#3d7a5a', '#5a4a7a', '#2f2f3e', '#a8743f', '#4a7a8a', '#8a4a7a'];
  const EYES = ['#8a4a3a', '#c83a4a', '#4a7ad0', '#7a4ab0', '#3a8a5a', '#b07a2a'];
  // 넥타이·리본은 턱 바로 아래라서 빨강·분홍은 입처럼 보인다. 그 색은 쓰지 않는다.
  const TIES = ['#3a4a8a', '#2a2a3a', '#d0a030', '#3a7a5a', '#6a4a9a'];
  function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  // 머리 모양·옷은 아바타에서 추정한 값(top.js)이 오면 그걸로 덮어쓴다.
  function lookFor(name, isUser) {
    if (isUser) return { hair: '#5a3a2a', cloth: '#e0a040', style: 'short', fringe: 'messy', outfit: 'hoodie', eye: '#5a3a2a', shirt: '#f4f0e8' };
    const h = hash(name), S = ZS.SPRITES, pick = (list, k) => list[(h >>> k) % list.length];
    return { hair: HAIRS[h % HAIRS.length], cloth: pick(CLOTHES, 4), style: pick(S.STYLES, 8), fringe: pick(S.FRINGES, 11),
             outfit: pick(S.OUTFITS, 14), eye: pick(EYES, 17), tie: pick(TIES, 20), ahoge: ((h >>> 23) & 3) === 0 };
  }

  class Stage {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.S = opts.scale || 2; // 논리 픽셀 하나를 몇 픽셀로 그릴지. 화면 배율에 맞춰 올리면 글자가 선명하다.
      canvas.width = A().W * this.S; canvas.height = A().H * this.S;
      this.ctx = canvas.getContext('2d');
      this.ctx.imageSmoothingEnabled = false;
      this.light = document.createElement('canvas');
      this.light.width = canvas.width; this.light.height = canvas.height;
      this.lctx = this.light.getContext('2d');
      this.rules = opts.rules || ZS.RULES;
      this.onChange = opts.onChange || (() => {});
      this.onPlay = opts.onPlay || (() => {});
      this.env = { place: 'room', time: 'day', weather: 'none' };
      this.actors = new Map();
      this.partner = null;
      this.fx = [];       // 하트 파티클
      this.title = null;  // 장소가 바뀔 때 뜨는 제목
      this.fade = 0;
      this.queue = [];
      this.busy = 0;
      this.t = 0;
      this.weatherSeed = Array.from({ length: 80 }, (_, i) => [(i * 53) % 192, (i * 97) % 112, 0.6 + ((i * 31) % 10) / 10]);
      this.ensureActor('Guest', true);
      this.running = false;
    }

    start() {
      if (this.running) return;
      this.running = true;
      let last = performance.now();
      const tick = (now) => {
        if (!this.running) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        this.update(dt); this.draw();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    stop() { this.running = false; }

    // ---------- 인물 ----------
    ensureActor(name, isUser = false) {
      let a = this.actors.get(name);
      if (a) {
        if (a.gone) { a.gone = false; a.x = a.homeX > 96 ? 206 : -14; a.tx = a.homeX; }
        return a;
      }
      const others = [...this.actors.values()].filter((v) => !v.isUser).length;
      const homeX = isUser ? 70 : [118, 150, 30, 176][others % 4];
      a = { name, isUser, look: lookFor(name, isUser), hash: hash(name), x: isUser ? homeX : 206, tx: homeX, homeX,
            hairLength: null, gender: null, locked: false, votes: { f: 0, m: 0 },
            mood: null, emote: null, emoteT: 0, flags: {}, flagT: 0, shake: 0, hop: 0, blinkT: 2 + Math.random() * 3, walkT: 0, gone: false };
      this.actors.set(name, a);
      if (!isUser) this.applyTraits(a);
      return a;
    }

    // ---------- 외형 ----------
    // 머리 모양·옷은 단서로 고른다. 단서가 강한 순서: 사용자가 이름표를 눌러 정한 것 > 지문 대명사(그녀/그)
    // > 아바타에서 추정한 머리 길이 > 이름 해시. 같은 단서 안에서는 이름 해시로 하나를 골라 늘 같은 모습이 된다.
    applyTraits(a) {
      const S = ZS.SPRITES, h = a.hash;
      // 머리 길이로 성별을 짐작하지 않는다 (단발 여캐가 남캐가 됐던 문제). 성별은 대명사나 사용자 선택으로만.
      // 성별을 모를 때: 긴 머리면 긴 머리 계열, 그 외는 단발(남녀 모두 어색하지 않은 모양). 옷은 바지 쪽.
      const LONG = ['long', 'twin', 'pony'];
      let styles, outfits;
      if (a.gender === 'f') { styles = a.hairLength === 'long' || !a.hairLength ? LONG : ['bob']; outfits = ['dress', 'uniform']; }
      else if (a.gender === 'm') { styles = ['short']; outfits = ['suit', 'hoodie', 'tee']; }
      else if (a.hairLength === 'long') { styles = LONG; outfits = ['dress', 'uniform']; }
      else if (a.hairLength) { styles = ['bob']; outfits = ['suit', 'hoodie', 'tee']; }
      else { styles = S.STYLES; outfits = S.OUTFITS; }
      a.look.style = styles[(h >>> 8) % styles.length];
      a.look.outfit = outfits[(h >>> 14) % outfits.length];
    }
    // 아바타에서 뽑은 색과 머리 길이.
    setLook(name, look) {
      const a = this.actors.get(name); if (!a) return;
      const { hairLength, ...rest } = look;
      Object.assign(a.look, rest);
      if (hairLength) a.hairLength = hairLength;
      this.applyTraits(a);
    }
    // 지문 대명사 한 표. 사용자가 직접 정했으면 바꾸지 않는다.
    voteGender(a, p) {
      if (!p || a.isUser) return;
      a.votes[p]++;
      if (a.locked) return;
      const g = a.votes.f > a.votes.m ? 'f' : a.votes.m > a.votes.f ? 'm' : null;
      if (g !== a.gender) { a.gender = g; this.applyTraits(a); }
    }
    // 패널의 "인물" 메뉴에서 외형을 정할 때. g: 'f' | 'm' | null(자동: 대명사·아바타로 추정)
    setGender(name, g) {
      const a = this.actors.get(name); if (!a || a.isUser) return;
      if (g) { a.gender = g; a.locked = true; }
      else { a.locked = false; a.gender = a.votes.f > a.votes.m ? 'f' : a.votes.m > a.votes.f ? 'm' : null; }
      this.applyTraits(a); this.onChange(this.snapshot());
    }
    // 메뉴에 보여줄 인물 목록 (유저 제외)
    people() {
      return [...this.actors.values()].filter((a) => !a.isUser).map((a) => ({ name: a.name, choice: a.locked ? a.gender : null }));
    }

    // ---------- 이벤트 ----------
    // ev: analyzer.js 의 출력. instant 면 효과 없이 상태만 맞춘다 (지난 대화 복원용).
    push(ev, instant = false) {
      if (instant) { this.applyState(ev, true); return; }
      this.queue.push(ev);
    }

    applyState(ev, instant) {
      const env = this.env;
      let placeChanged = false;
      if (ev.place && ev.place !== env.place) { placeChanged = true; if (instant) env.place = ev.place; }
      if (ev.time) env.time = ev.time;
      if (ev.weather) env.weather = ev.weather === 'clear' ? 'none' : ev.weather;
      // 해설(이름 없는 말풍선)은 배경만 바꾼다. "까마귀가 울었다" 같은 주변 묘사를
      // 인물 감정으로 잘못 붙이는 일이 많아서 감정·행동은 쓰지 않는다.
      let speaker;
      if (ev.narrator || !ev.speaker && !ev.isUser) {
        speaker = this.actors.get('Guest');
        ev = { ...ev, emotions: [], actions: [] };
      } else {
        speaker = this.ensureActor(ev.isUser ? 'Guest' : ev.speaker, ev.isUser);
        if (!ev.isUser) { this.partner = speaker.name; this.voteGender(speaker, ev.pronoun); }
      }
      const lastEmotion = ev.emotions[ev.emotions.length - 1];
      if (lastEmotion) speaker.mood = lastEmotion;
      if (instant) {
        for (const id of ev.actions) if (id === 'leave') speaker.gone = true;
        for (const a of this.actors.values()) { if (!a.gone) { a.x = a.tx = a.homeX; } }
        this.onChange(this.snapshot());
      }
      return { ev, placeChanged, speaker };
    }

    play(ev) {
      this.onPlay(ev);
      const r = this.applyState(ev, false);
      ev = r.ev;
      const s = r.speaker;
      const partner = s.isUser ? (this.partner && this.actors.get(this.partner)) : this.actors.get('Guest');
      let delay = 0;

      if (r.placeChanged) {
        this.fade = 1; delay = 0.7;
        const next = ev.place;
        setTimeout(() => {
          this.env.place = next;
          for (const a of this.actors.values()) if (!a.gone) { a.x = a.tx = a.homeX; }
          const p = this.rules.places.find((x) => x.id === next);
          this.title = { text: p ? p.name : next, t: 2.2 };
        }, 350);
      }

      setTimeout(() => {
        for (const id of ev.actions) {
          if (!partner) break;
          if (id === 'approach') s.tx = partner.x + (s.x < partner.x ? -14 : 14);
          if (id === 'hug' || id === 'kiss') {
            const mid = (s.x + partner.x) / 2;
            const left = s.x < partner.x ? s : partner, right = left === s ? partner : s;
            left.tx = mid - 6; right.tx = mid + 6; left.close = right.close = 4;
            this.burst(mid, FLOOR_Y - 26, id === 'kiss' ? 10 : 6, '#ff5a7a');
          }
          if (id === 'together') {
            // 둘이 나란히 반대편으로 걸어간다.
            const dir = s.homeX < 96 ? 1 : -1;
            const base = Math.max(40, Math.min(152, (s.x + partner.x) / 2 + dir * 40));
            s.tx = base - 7 * dir; partner.tx = base + 7 * dir;
          }
          if (id === 'away') s.tx = s.x + (s.x < partner.x ? -24 : 24);
          if (id === 'leave') { s.tx = s.x < 96 ? -20 : 212; s.leaving = true; }
        }
        const em = ev.emotions.slice(0, 2);
        em.forEach((id, i) => setTimeout(() => this.emote(s, id), i * 900));
        // 아무 감정도 안 잡혀도 누가 말하는지는 보이게 한다.
        if (!em.length && !ev.narrator && s) { s.emote = 'talk'; s.emoteT = 1.2; s.hop = 0.25; }
        this.onChange(this.snapshot());
      }, delay * 1000);

      return BEAT + delay + Math.max(0, Math.min(2, ev.emotions.length) - 1) * 0.9;
    }

    emote(a, id) {
      const rule = this.rules.emotions.find((e) => e.id === id);
      a.emote = rule ? rule.emote : id; a.emoteT = 1.8; a.hop = 0.25;
      a.flags = { smile: id === 'happy' || id === 'love' || id === 'proud', blush: id === 'love' || id === 'shy', blink: id === 'sleepy',
                  sad: id === 'sad', angry: id === 'angry', surprise: id === 'surprise' };
      a.flagT = 2.4;
      if (id === 'love') this.burst(a.x, FLOOR_Y - 24, 5, '#ff7a9a');
      if (id === 'angry') a.shake = 0.5;
    }

    burst(x, y, n, color) {
      for (let i = 0; i < n; i++) this.fx.push({ x: x + (Math.random() - 0.5) * 16, y, vx: (Math.random() - 0.5) * 14, vy: -18 - Math.random() * 16, t: 1.2 + Math.random() * 0.5, c: color });
    }

    snapshot() {
      const list = [...this.actors.values()].filter((a) => !a.isUser);
      return { env: { ...this.env }, partner: this.partner,
               actors: list.map((a) => ({ name: a.name, mood: a.mood, gone: a.gone, gender: a.gender, locked: a.locked, votes: a.votes })) };
    }
    restore(s) {
      if (!s) return;
      Object.assign(this.env, s.env || {});
      for (const it of s.actors || []) {
        const a = this.ensureActor(it.name, false);
        a.mood = it.mood || null;
        a.gender = it.gender || null; a.locked = !!it.locked; a.votes = it.votes || { f: 0, m: 0 };
        this.applyTraits(a);
        a.x = a.tx = a.homeX;
        if (it.gone) { a.gone = true; a.x = a.tx = -40; }
      }
      this.partner = s.partner || this.partner;
    }

    // 목표 위치가 겹치지 않게 최소 간격을 둔다. 화면 밖으로 나가는 인물은 빼고 센다.
    keepApart() {
      const GAP = 19, L = 12, R = 180;
      const list = [...this.actors.values()].filter((a) => !a.gone && !a.leaving).sort((p, q) => p.tx - q.tx);
      for (let i = 1; i < list.length; i++) {
        // 포옹·입맞춤 중인 두 사람은 더 붙을 수 있다.
        const gap = list[i].close > 0 && list[i - 1].close > 0 ? 15 : GAP;
        if (list[i].tx - list[i - 1].tx < gap) list[i].tx = list[i - 1].tx + gap;
      }
      const over = list.length ? list[list.length - 1].tx - R : 0;
      if (over > 0) for (const a of list) a.tx -= over;
      for (const a of list) if (a.tx < L) a.tx = L;
    }

    // ---------- 갱신 ----------
    update(dt) {
      this.t += dt;
      if (this.busy > 0) this.busy -= dt;
      if (this.busy <= 0 && this.queue.length) {
        const ev = this.queue.shift();
        const speed = this.queue.length > 3 ? 0.45 : 1;
        this.busy = this.play(ev) * speed;
      }
      this.keepApart();
      for (const a of this.actors.values()) {
        const d = a.tx - a.x;
        if (Math.abs(d) > 0.5) { a.x += Math.sign(d) * Math.min(Math.abs(d), 38 * dt); a.walkT += dt; }
        else { a.x = a.tx; a.walkT = 0; if (a.leaving) { a.leaving = false; a.gone = true; } }
        if (a.emoteT > 0) a.emoteT -= dt;
        if (a.flagT > 0) { a.flagT -= dt; if (a.flagT <= 0) a.flags = {}; }
        if (a.shake > 0) a.shake -= dt;
        if (a.hop > 0) a.hop -= dt;
        if (a.close > 0) a.close -= dt;
        a.blinkT -= dt; if (a.blinkT < -0.12) a.blinkT = 2 + Math.random() * 3;
      }
      for (const f of this.fx) { f.t -= dt; f.y += f.vy * dt; f.x += f.vx * dt; f.vy += 10 * dt; }
      this.fx = this.fx.filter((f) => f.t > 0);
      if (this.title) { this.title.t -= dt; if (this.title.t <= 0) this.title = null; }
      if (this.fade > 0) this.fade = Math.max(0, this.fade - dt * 1.4);
    }

    // ---------- 그리기 ----------
    draw() {
      const { ctx } = this, art = A();
      ctx.setTransform(this.S, 0, 0, this.S, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      const env = { time: this.env.time, weather: this.env.weather, t: this.t };
      const indoor = art.drawPlace(ctx, this.env.place, env);

      const list = [...this.actors.values()].filter((a) => !a.gone || a.leaving).sort((p, q) => p.x - q.x);
      for (const a of list) {
        const sx = a.shake > 0 ? Math.round(Math.sin(this.t * 60)) : 0;
        const step = a.walkT > 0 && Math.floor(a.walkT * 8) % 2 === 1;
        const bob = a.walkT > 0 ? step : Math.floor(this.t * 1.6 + a.homeX) % 2 === 0;
        const blink = a.flags.blink || a.blinkT < 0;
        const hy = a.hop > 0 ? -Math.round(Math.sin((0.25 - a.hop) / 0.25 * Math.PI) * 3) : 0;
        // 감정 효과가 끝나도 마지막 감정이 얼굴에 은은하게 남는다 (홍조·눈썹).
        const m = a.mood, f = a.flags;
        a.headY = art.drawChar(ctx, a.look, a.x + sx, FLOOR_Y + hy, {
          step, bob, blink, smile: f.smile, surprise: f.surprise,
          blush: f.blush || m === 'love' || m === 'shy', sad: f.sad || m === 'sad', angry: f.angry || m === 'angry' });
      }

      this.drawWeather(ctx, env, indoor);
      this.drawLight(env, indoor);

      // 하트 파티클
      for (const f of this.fx) { ctx.globalAlpha = Math.min(1, f.t * 1.5); art.drawHeart(ctx, f.x, f.y, f.c); }
      ctx.globalAlpha = 1;

      this.drawTags(ctx, list);
      for (const a of list) if (a.emoteT > 0 && a.emote) art.drawEmote(ctx, a.emote, a.x, a.headY - 1, this.t);
      this.drawSceneChip(ctx);

      if (this.title) {
        const a = Math.min(1, this.title.t * 2, (2.2 - this.title.t) * 4);
        ctx.globalAlpha = a * 0.7; art.rect(ctx, 0, 34, art.W, 18, '#140e1e'); ctx.globalAlpha = a;
        this.text(this.title.text, art.W / 2, 46.5, '#fff4dc', 8, 'center', false, 700); ctx.globalAlpha = 1;
      }
      if (this.fade > 0) { ctx.globalAlpha = Math.sin(this.fade * Math.PI); art.rect(ctx, 0, 0, art.W, art.H, '#000'); ctx.globalAlpha = 1; }
    }

    // 어둠을 깔고 광원 자리만 지운 다음, 광원 색을 더해 따뜻한 빛 웅덩이를 만든다.
    drawLight(env, indoor) {
      const amb = (AMBIENT[this.env.time] || AMBIENT.day)[indoor ? 'in' : 'out'];
      const alpha = Math.min(0.75, amb[0] + (env.dark || 0));
      const { ctx, lctx, light } = this;
      const fl = (l) => l.flicker ? 1 + Math.sin(this.t * 9 + l.x) * 0.04 + Math.sin(this.t * 23 + l.y) * 0.03 : 1;
      if (alpha > 0.01) {
        lctx.setTransform(this.S, 0, 0, this.S, 0, 0);
        lctx.globalCompositeOperation = 'source-over';
        lctx.clearRect(0, 0, A().W, A().H);
        lctx.globalAlpha = alpha; lctx.fillStyle = amb[1]; lctx.fillRect(0, 0, A().W, A().H); lctx.globalAlpha = 1;
        lctx.globalCompositeOperation = 'destination-out';
        for (const l of env.lights) {
          const r = l.r * fl(l);
          const gr = lctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
          gr.addColorStop(0, 'rgba(0,0,0,0.95)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          lctx.fillStyle = gr; lctx.fillRect(l.x - r, l.y - r, r * 2, r * 2);
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(light, 0, 0);
        ctx.setTransform(this.S, 0, 0, this.S, 0, 0);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const l of env.lights) {
        const r = l.r * 0.8 * fl(l);
        const gr = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, r);
        const a = (l.a || 0.3) * (alpha > 0.3 ? 1 : 0.6);
        gr.addColorStop(0, hexA(l.c, a)); gr.addColorStop(1, hexA(l.c, 0));
        ctx.fillStyle = gr; ctx.fillRect(l.x - r, l.y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    drawWeather(ctx, env, indoor) {
      const w = this.env.weather; if (w !== 'rain' && w !== 'snow') return;
      const art = A();
      const areas = indoor ? env.windows : [[0, 0, art.W, art.H]];
      for (const [x0, y0, ww, hh] of areas) {
        ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, ww, hh); ctx.clip();
        for (const [sx, sy, sp] of this.weatherSeed) {
          if (w === 'rain') {
            const y = (sy + this.t * 140 * sp) % 112, x = (sx - y * 0.25 + 200) % 192;
            ctx.globalAlpha = 0.7; art.rect(ctx, x, y, 1, 4, '#b8d4f8'); ctx.globalAlpha = 1;
          } else {
            const y = (sy + this.t * 14 * sp) % 112, x = (sx + Math.sin(this.t + sy) * 4 + 192) % 192;
            art.rect(ctx, x, y, sp > 1.1 ? 2 : 1, sp > 1.1 ? 2 : 1, '#ffffff');
          }
        }
        ctx.restore();
      }
    }

    // 발밑 이름판: 반투명한 둥근 띠 하나에 "이름 · 감정". 테두리 없음.
    // 인물이 붙어 있으면 이름판끼리 겹치지 않게 옆으로 벌린다.
    drawTags(ctx, list) {
      const plates = [];
      for (const a of list) {
        if (a.x < -10 || a.x > 202) continue;
        const name = a.isUser ? '나' : a.name;
        const mood = a.mood && this.rules.emotions.find((e) => e.id === a.mood);
        const nameW = this.measure(name, 5, 700), moodW = mood ? this.measure(mood.name, 4.5, 500) : 0;
        const w = Math.round(nameW + (mood ? moodW + 7 : 0) + 8);
        plates.push({ a, name, mood, nameW, w, cx: a.x });
      }
      plates.sort((p, q) => p.cx - q.cx);
      for (let i = 1; i < plates.length; i++) {
        const p = plates[i - 1], q = plates[i], need = p.cx + p.w / 2 + 2 + q.w / 2;
        if (q.cx < need) q.cx = need;
      }
      const R = A().W - 2;
      const over = plates.length ? plates[plates.length - 1].cx + plates[plates.length - 1].w / 2 - R : 0;
      if (over > 0) for (const t of plates) t.cx -= over;
      for (const t of plates) if (t.cx - t.w / 2 < 2) t.cx = 2 + t.w / 2;

      const y = FLOOR_Y + 2, h = 8;
      for (const t of plates) {
        const { a, mood, cx, w } = t, x = Math.round(cx - w / 2);
        // 둥근 띠: 네 모서리 한 칸씩 비운 사각형
        ctx.globalAlpha = 0.62;
        A().rect(ctx, x + 1, y, w - 2, h, '#120c1c'); A().rect(ctx, x, y + 1, w, h - 2, '#120c1c');
        ctx.globalAlpha = 1;
        const nx = x + 4;
        this.text(t.name, nx, y + 6, a.isUser ? '#ffd877' : '#ffffff', 5, 'left', false, 700);
        if (mood) {
          const mx = nx + t.nameW + 2;
          A().rect(ctx, mx, y + 3, 2, 2, mood.color);
          this.text(mood.name, mx + 4, y + 6, mood.color, 4.5, 'left', false, 500);
        }
      }
    }

    drawSceneChip(ctx) {
      const R = this.rules, env = this.env;
      const nm = (list, id) => (list.find((x) => x.id === id) || {}).name;
      const parts = [nm(R.places, env.place), nm(R.times, env.time), env.weather !== 'none' && nm(R.weathers, env.weather)].filter(Boolean);
      const s = parts.join(' · ');
      // 왼쪽 위 장소 표시: 발밑 이름판과 같은 반투명 띠 (테두리 없음)
      const w = Math.round(this.measure(s, 5, 700) + 8);
      ctx.globalAlpha = 0.55; A().rect(ctx, 5, 4, w - 2, 9, '#120c1c'); A().rect(ctx, 4, 5, w, 7, '#120c1c'); ctx.globalAlpha = 1;
      this.text(s, 8, 10.6, '#f0eaf8', 5, 'left', false, 700);
    }

    box(x, y, w, h, bg, border) {
      const r = (xx, yy, ww, hh, c) => A().rect(this.ctx, xx, yy, ww, hh, c);
      x = Math.round(x); y = Math.round(y); w = Math.round(w);
      r(x + 1, y, w - 2, h, border); r(x, y + 1, w, h - 2, border);
      r(x + 1, y + 1, w - 2, h - 2, bg);
    }
    measure(s, size, weight) {
      this.ctx.font = `${weight} ${size}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
      return this.ctx.measureText(s).width;
    }
    text(s, x, y, color, size, align = 'left', outline = false, weight = 500) {
      const ctx = this.ctx;
      ctx.font = `${weight} ${size}px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
      if (outline) { ctx.lineWidth = 2; ctx.strokeStyle = '#2b2035'; ctx.strokeText(s, x, y); }
      ctx.fillStyle = color; ctx.fillText(s, x, y);
    }
  }

  function hexA(c, a) {
    const n = parseInt(c.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  ZS.Stage = Stage;
  ZS.lookFor = lookFor;
})(globalThis);
