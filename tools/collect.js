// 채팅 iframe 안에서 실행: 목록을 맨 위부터 끝까지 스크롤하면서 말풍선을 전부 모은다.
// 제타 목록은 가상 스크롤이라 화면에 보이는 말풍선만 DOM 에 있어서 한 번에 읽을 수 없다.
// 읽기만 하고 아무것도 누르거나 보내지 않는다. 결과는 JSON 문자열.
(async () => {
  const text = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const row0 = document.querySelector('[data-index]');
  if (!row0) return JSON.stringify({ error: 'no rows' });
  let box = row0.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  if (!box) return JSON.stringify({ error: 'no scroller' });

  const got = new Map();
  const grab = () => {
    for (const chat of document.querySelectorAll('.chat')) {
      const slide = chat.closest('.swiper-slide');
      if (slide && !slide.classList.contains('swiper-slide-active')) continue;
      const row = chat.closest('[data-index]'); if (!row) continue;
      let b = chat;
      while (b.parentElement && b.parentElement.querySelectorAll('.chat').length === 1 && !b.parentElement.matches('[data-index], .swiper-slide')) b = b.parentElement;
      const avatar = b.querySelector('img[alt]');
      const isUser = !avatar && !!b.querySelector('.self-end, .justify-end, .items-end');
      const clone = chat.cloneNode(true); clone.querySelectorAll('em').forEach((e) => e.remove());
      const narration = [...chat.querySelectorAll('em')].map(text).filter(Boolean);
      const dialogue = [...clone.querySelectorAll('p')].map(text).filter(Boolean);
      if (!dialogue.length && text(clone)) dialogue.push(text(clone));
      const speaker = avatar ? avatar.alt : isUser ? 'Guest' : null;
      const key = (speaker || '-') + '|' + narration.join('|') + '#' + dialogue.join('|');
      const idx = +row.dataset.index;
      if (!got.has(key)) got.set(key, { index: idx, order: got.size, speaker, isUser, narrator: !avatar && !isUser, narration, dialogue });
    }
  };
  const start = box.scrollTop;
  box.scrollTop = 0; await sleep(600);
  for (let guard = 0; guard < 400; guard++) {
    grab();
    if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) break;
    box.scrollTop += Math.max(200, box.clientHeight * 0.7);
    await sleep(250);
  }
  grab();
  box.scrollTop = start;
  const items = [...got.values()].sort((a, b) => a.index - b.index || a.order - b.order);
  return JSON.stringify({ count: items.length, items });
})()
