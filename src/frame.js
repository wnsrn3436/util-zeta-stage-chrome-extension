// 채팅 iframe(frame.pingpong.ai) 안에서 돈다. 말풍선을 읽어 바깥 페이지(zeta-ai.io)로 보낸다.
//
// 제타 채팅 DOM (확인한 구조)
//   [data-index]                  목록 한 줄. data-index 가 시간 순서 (가상 스크롤)
//     div#message-…               확정된 메시지 하나
//     .swiper > .swiper-slide     방금 받은 답변. 다시 생성하면 슬라이드가 늘고, 보이는 건 -active 하나
//   말풍선 하나 = .chat 하나
//     img[alt=이름]               인물 아바타 (인물 말풍선에만 있다)
//     .chat 안의 텍스트는 대사, <em> 은 지문
//   아바타가 없고 오른쪽 정렬(self-end 등)이면 유저, 아니면 해설.
//
// 제타 화면 구조가 바뀌면 이 파일의 collect / readBubble 만 고치면 된다.
(function () {
  if (window.top === window) return;
  const TOP_ORIGIN = 'https://zeta-ai.io';
  const SETTLE_MS = 1400;   // 답변이 스트리밍되는 동안은 보내지 않는다. 이 시간 동안 안 바뀌면 완성으로 본다.

  const text = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim();

  // .chat 하나를 감싸는 말풍선 영역: 다른 .chat 을 품지 않는 가장 바깥 조상
  function bubbleOf(chat) {
    let el = chat;
    while (el.parentElement && el.parentElement.querySelectorAll('.chat').length === 1 && !el.parentElement.matches('[data-index], .swiper-slide')) el = el.parentElement;
    return el;
  }

  function readBubble(chat) {
    const box = bubbleOf(chat);
    const avatar = box.querySelector('img[alt]');
    const narration = [...chat.querySelectorAll('em')].map(text).filter(Boolean);
    const clone = chat.cloneNode(true);
    clone.querySelectorAll('em').forEach((e) => e.remove());
    const dialogue = [...clone.querySelectorAll('p')].map(text).filter(Boolean);
    if (!dialogue.length && text(clone)) dialogue.push(text(clone));
    const isUser = !avatar && !!box.querySelector('.self-end, .justify-end, .items-end');
    const speaker = avatar ? avatar.alt || null : isUser ? 'Guest' : null;
    return { speaker, isUser, narrator: !avatar && !isUser, avatar: avatar ? avatar.src : null, narration, dialogue };
  }

  // 내용 서명. 같은 말풍선이 다시 그려지거나 스와이퍼에서 확정 메시지로 옮겨 가도 같은 값이 나온다.
  function sign(m) {
    const s = (m.speaker || '-') + '|' + m.narration.join('|') + '#' + m.dialogue.join('|');
    let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36) + s.length.toString(36);
  }

  function collect() {
    const out = [];
    for (const chat of document.querySelectorAll('.chat')) {
      const slide = chat.closest('.swiper-slide');
      if (slide && !slide.classList.contains('swiper-slide-active')) continue; // 안 보이는 다른 답변
      const row = chat.closest('[data-index]');
      if (!row) continue;
      out.push({ chat, row: Number(row.dataset.index) });
    }
    // 같은 줄 안에서는 DOM 순서가 곧 읽는 순서다.
    out.forEach((o, i) => (o.order = o.row * 1000 + (i % 1000)));
    return out;
  }

  const pos = new Map(); // 위치 키 -> { sig, since, sent }
  let first = true;

  function scan() {
    const list = collect();
    if (!list.length) return;
    const now = Date.now();
    const ready = [];
    const perRow = new Map();
    for (const o of list) {
      const n = perRow.get(o.row) || 0; perRow.set(o.row, n + 1);
      const at = o.row + ':' + n;
      const m = readBubble(o.chat);
      if (!m.narration.length && !m.dialogue.length) continue;
      m.sig = sign(m); m.index = o.row * 1000 + n;
      let s = pos.get(at);
      if (!s || s.sig !== m.sig) { s = { sig: m.sig, since: now, sent: false }; pos.set(at, s); }
      if (!s.sent && (first || now - s.since >= SETTLE_MS)) { s.sent = true; ready.push(m); }
    }
    if (ready.length) {
      ready.sort((a, b) => a.index - b.index);
      window.top.postMessage({ source: 'zeta-stage', type: 'messages', history: first, items: ready }, TOP_ORIGIN);
    }
    first = false;
  }

  window.top.postMessage({ source: 'zeta-stage', type: 'hello' }, TOP_ORIGIN);
  // 처음엔 목록이 그려질 때까지 조금 기다린다.
  setTimeout(() => { scan(); setInterval(scan, 500); }, 1500);
})();
