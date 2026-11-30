// 테스트용: 채팅 iframe 의 최근 말풍선 몇 개를 "방금 들어온 메시지"로 바깥 페이지에 다시 보낸다.
// 실제로 채팅을 보내지는 않는다. node tools/cdp.mjs pingpong.ai/v1/index @tools/replay.js
(() => {
  const K = globalThis.__replayK || 6;
  const text = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim();
  const chats = [...document.querySelectorAll('.chat')].filter((c) => { const s = c.closest('.swiper-slide'); return (!s || s.classList.contains('swiper-slide-active')) && c.closest('[data-index]'); });
  const items = chats.slice(-K).map((chat, i) => {
    let box = chat;
    while (box.parentElement && box.parentElement.querySelectorAll('.chat').length === 1 && !box.parentElement.matches('[data-index], .swiper-slide')) box = box.parentElement;
    const avatar = box.querySelector('img[alt]');
    const clone = chat.cloneNode(true); clone.querySelectorAll('em').forEach((e) => e.remove());
    const isUser = !avatar && !!box.querySelector('.self-end, .justify-end, .items-end');
    return { speaker: avatar ? avatar.alt : isUser ? 'Guest' : null, isUser, narrator: !avatar && !isUser, avatar: avatar ? avatar.src : null,
             narration: [...chat.querySelectorAll('em')].map(text).filter(Boolean),
             dialogue: [...clone.querySelectorAll('p')].map(text).filter(Boolean).concat(clone.querySelector('p') ? [] : [text(clone)].filter(Boolean)),
             sig: 'replay-' + Date.now() + '-' + i, index: 1e9 + Date.now() % 1e6 * 10 + i };
  });
  window.top.postMessage({ source: 'zeta-stage', type: 'messages', history: false, items }, 'https://zeta-ai.io');
  return items.map((m) => (m.speaker || '해설') + ': ' + (m.narration[0] || m.dialogue[0] || '').slice(0, 30));
})()
