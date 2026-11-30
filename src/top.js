// 바깥 페이지(zeta-ai.io)에서 돈다. 채팅방 화면 옆에 도트 무대 패널을 띄우고,
// frame.js 가 보낸 메시지를 analyzer → stage 로 넘긴다. 진행 상태는 채팅방마다 저장한다.
(function () {
  const ZS = globalThis.ZS;
  const FRAME_ORIGIN = 'https://frame.pingpong.ai';
  const CHAT_W = 480;     // 제타 채팅 열 너비
  const PANEL_W = 400;

  let ui = null, stage = null, roomId = null, room = null, saveTimer = 0;

  const roomOf = (p) => (p.match(/\/rooms\/([0-9a-f-]{36})/) || [])[1] || null;

  // ---------- 저장 ----------
  function load(id) {
    return new Promise((r) => chrome.storage.local.get('room:' + id, (v) => r(v['room:' + id] || null)));
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (!roomId || !stage) return;
      room.snapshot = stage.snapshot();
      room.seen = room.seen.slice(-600);
      chrome.storage.local.set({ ['room:' + roomId]: room });
    }, 400);
  }

  // ---------- 아바타에서 외형 색 뽑기 ----------
  // 판정은 src/avatar.js (배경·피부를 빼고 위쪽에서 가장 큰 색 덩어리 = 머리색). 여기서는 사진을 받아 넘기기만 한다.
  const lookCache = new Map();
  function lookFromAvatar(name, url) {
    if (lookCache.has(name) || !url) return;
    lookCache.set(name, null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N);
        const r = ZS.avatarLook(x.getImageData(0, 0, N, N).data, N);
        if (!r) return; // 기본 실루엣(프로필 사진 없음): 이름 기반 외형 그대로
        const look = { hair: r.hair, cloth: r.cloth, hairLength: r.hairLength };
        lookCache.set(name, look);
        if (stage) stage.setLook(name, look);
      } catch (e) { /* CORS 실패면 이름 기반 기본 외형을 그대로 쓴다 */ }
    };
    img.src = ZS.bigAvatarUrl(url);
  }

  // ---------- 패널 ----------
  function mount() {
    const host = document.createElement('div');
    host.id = 'zeta-stage-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>
        .panel { position: fixed; z-index: 2147483000; width: ${PANEL_W}px; background: #1c1726; border: 1px solid #3a3150;
                 border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,.45); font: 12px/1.4 "Malgun Gothic", sans-serif; color: #e8e2f0; overflow: hidden; }
        .bar { display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: #261f35; cursor: grab; user-select: none; touch-action: none; }
        .panel.drag .bar { cursor: grabbing; }
        .bar b { flex: 1; font-size: 12px; letter-spacing: .02em; }
        .bar button { all: unset; cursor: pointer; padding: 2px 9px; border-radius: 999px; font-size: 11px; line-height: 16px;
                      color: #e8e2f0; background: #352c4a; border: 1px solid #4e4268; }
        .bar button:hover { background: #45395f; border-color: #6a5a8e; }
        .bar button:active { transform: translateY(1px); }
        .bar button.open { background: #6a4ab0; border-color: #8a6ad8; color: #fff; }
        .bar button.min { padding: 2px 7px; }
        canvas { display: block; width: ${PANEL_W - 16}px; margin: 8px; image-rendering: pixelated; border-radius: 6px; }
        .log { padding: 0 10px 8px; min-height: 18px; color: #ff9ab4; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .panel.min canvas, .panel.min .log, .panel.min .people { display: none; }
        .people { padding: 6px 10px 2px; border-bottom: 1px solid #3a3150; }
        .people .row { display: flex; align-items: center; gap: 6px; padding: 3px 0; }
        .people .row span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .people button { all: unset; cursor: pointer; padding: 1px 8px; border-radius: 10px; background: #2c2440; color: #cfc6e0; font-size: 11px; }
        .people button.on { background: #6a4ab0; color: #fff; }
        .people .hint { color: #8a80a0; font-size: 11px; padding: 2px 0 4px; }
      </style>
      <div class="panel">
        <div class="bar" title="끌어서 옮기기 · 두 번 누르면 원래 자리로"><b>Zeta Stage</b><button class="who" title="인물 외형 고르기">인물 ▾</button><button class="reset" title="이 채팅방의 무대 기록을 지웁니다">초기화</button><button class="min" title="접기">—</button></div>
        <div class="people" hidden></div>
        <canvas></canvas>
        <div class="log"></div>
      </div>`;
    document.documentElement.appendChild(host);
    const panel = root.querySelector('.panel');
    root.querySelector('.min').onclick = () => panel.classList.toggle('min');
    root.querySelector('.reset').onclick = async () => {
      if (!roomId) return;
      await chrome.storage.local.remove('room:' + roomId);
      unmountStage(); await openRoom(roomId, true);
    };
    ui = { host, root, panel, canvas: root.querySelector('canvas'), log: root.querySelector('.log'), menu: root.querySelector('.people'), pos: null };
    enableDrag(root.querySelector('.bar'), panel);
    // "인물" 메뉴: 외형 추정이 틀렸을 때 인물마다 [자동 / 여 / 남] 을 고른다. 움직임은 바꾸지 않는다.
    const who = root.querySelector('.who');
    who.onclick = () => {
      ui.menu.hidden = !ui.menu.hidden;
      who.classList.toggle('open', !ui.menu.hidden);
      who.textContent = ui.menu.hidden ? '인물 ▾' : '인물 ▴';
      if (!ui.menu.hidden) renderPeople();
    };
    ui.menu.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-name]'); if (!b || !stage) return;
      stage.setGender(b.dataset.name, b.dataset.g || null);
      renderPeople();
    });
    chrome.storage.local.get('panelPos', (v) => { ui.pos = v.panelPos || null; place(); });
    place();
    addEventListener('resize', place);
  }

  function renderPeople() {
    if (!ui || !stage) return;
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const list = stage.people();
    ui.menu.innerHTML = list.length
      ? list.map((p) => `<div class="row"><span>${esc(p.name)}</span>` +
          [['', '자동'], ['f', '여'], ['m', '남']].map(([g, label]) =>
            `<button data-name="${esc(p.name)}" data-g="${g}" class="${(p.choice || '') === g ? 'on' : ''}">${label}</button>`).join('') + '</div>').join('') +
        '<div class="hint">자동은 지문의 그녀/그와 프로필 사진으로 머리 모양과 옷을 고릅니다.</div>'
      : '<div class="hint">아직 무대에 나온 인물이 없어요.</div>';
  }

  // 제목 줄을 잡고 끌어서 패널을 옮긴다. 놓은 자리는 저장해서 다음에도 그 자리에 뜬다.
  function enableDrag(bar, panel) {
    let start = null;
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      const r = panel.getBoundingClientRect();
      start = { px: e.clientX, py: e.clientY, x: r.left, y: r.top };
      bar.setPointerCapture(e.pointerId);
      panel.classList.add('drag');
      e.preventDefault();
    });
    bar.addEventListener('pointermove', (e) => {
      if (!start) return;
      ui.pos = clampPos(start.x + e.clientX - start.px, start.y + e.clientY - start.py);
      panel.style.left = ui.pos.x + 'px'; panel.style.top = ui.pos.y + 'px';
    });
    const end = () => {
      if (!start) return;
      start = null; panel.classList.remove('drag');
      chrome.storage.local.set({ panelPos: ui.pos });
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    // 제목 줄을 두 번 누르면 기본 위치로 돌아간다.
    bar.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      ui.pos = null; chrome.storage.local.remove('panelPos'); place();
    });
  }
  // 창 밖으로 나가 잡을 수 없게 되는 일을 막는다. 제목 줄 일부는 항상 화면 안에 남는다.
  function clampPos(x, y) {
    const w = ui.panel.offsetWidth;
    return { x: Math.round(Math.min(Math.max(x, 60 - w), innerWidth - 60)), y: Math.round(Math.min(Math.max(y, 0), innerHeight - 32)) };
  }

  // 사용자가 옮긴 자리가 있으면 거기에 둔다. 없으면 채팅 열 왼쪽 빈 공간에, 공간이 없으면 채팅 위쪽에 겹쳐 띄운다.
  function place() {
    if (!ui) return;
    if (ui.pos) {
      const p = clampPos(ui.pos.x, ui.pos.y);
      ui.panel.style.left = p.x + 'px'; ui.panel.style.top = p.y + 'px';
      return;
    }
    const side = (innerWidth - CHAT_W) / 2;
    const s = ui.panel.style;
    if (side >= PANEL_W + 24) { s.left = Math.max(12, side - PANEL_W - 16) + 'px'; s.top = '72px'; s.right = 'auto'; }
    else { s.left = Math.max(8, (innerWidth - PANEL_W) / 2) + 'px'; s.top = '64px'; }
  }

  function describe(ev) {
    const R = ZS.RULES, name = (list, id) => (list.find((x) => x.id === id) || {}).name || id;
    const parts = [];
    if (ev.place) parts.push('장소 ' + name(R.places, ev.place));
    if (ev.time) parts.push(name(R.times, ev.time));
    if (ev.weather) parts.push(name(R.weathers, ev.weather));
    if (!ev.narrator) { // 해설은 배경만 바꾼다 (stage.js applyState 참고)
      for (const e of ev.emotions) parts.push(name(R.emotions, e));
      for (const a of ev.actions) parts.push(name(R.actions, a));
    }
    return (ev.narrator ? '해설' : ev.speaker || '') + (parts.length ? ' · ' + parts.join(' · ') : '');
  }

  // ---------- 채팅방 ----------
  async function openRoom(id, fresh) {
    roomId = id;
    room = (!fresh && (await load(id))) || { seen: [], snapshot: null, maxIndex: -1 };
    if (!ui) mount();
    ui.host.style.display = '';
    const scale = Math.max(2, Math.ceil(((PANEL_W - 16) * (devicePixelRatio || 1)) / ZS.ART.W));
    stage = new ZS.Stage(ui.canvas, { scale, onChange: save, onPlay: (ev) => { ui.log.textContent = describe(ev); } });
    stage.restore(room.snapshot);
    for (const [n, look] of lookCache) if (look) stage.setLook(n, look);
    stage.start();
    ui.log.textContent = room.snapshot ? '이어서 보여줄게요.' : '대화를 읽는 중…';
  }
  function unmountStage() { if (stage) stage.stop(); stage = null; }

  function onMessages(msg) {
    if (!stage || !room) return;
    const seen = new Set(room.seen);
    // 말풍선은 내용 서명(sig)으로 구분한다. 답변이 스와이퍼에서 확정 메시지로 옮겨 가도 다시 재생하지 않는다.
    const fresh = msg.items.filter((m) => !seen.has(m.sig));
    if (msg.history) room.maxIndex = Math.max(-1, ...msg.items.map((m) => m.index));
    for (const m of fresh) {
      room.seen.push(m.sig);
      if (m.speaker && m.avatar) lookFromAvatar(m.speaker, m.avatar);
      const ev = { ...ZS.analyze(m), narrator: m.narrator };
      if (msg.history) {
        // 지난 대화는 효과 없이 상태만 맞춘다. 저장된 기록이 있으면 이미 반영된 것이라 건너뛴다.
        if (!room.snapshot) stage.push(ev, true);
        continue;
      }
      if (m.index <= room.maxIndex) continue; // 위로 스크롤해서 다시 그려진 옛 메시지
      room.maxIndex = m.index;
      stage.push(ev);
    }
    if (msg.history && !room.snapshot) ui.log.textContent = '지난 대화 ' + fresh.length + '개를 반영했어요.';
    save();
  }

  addEventListener('message', (e) => {
    if (e.origin !== FRAME_ORIGIN || !e.data || e.data.source !== 'zeta-stage') return;
    if (e.data.type === 'messages') onMessages(e.data);
  });

  // 제타는 페이지 이동 없이 주소만 바뀌므로 주소를 지켜본다.
  let last = null;
  setInterval(() => {
    const id = roomOf(location.pathname);
    if (id === last) return;
    last = id;
    unmountStage();
    if (id) openRoom(id);
    else if (ui) ui.host.style.display = 'none';
  }, 500);
})();
