// 채팅 iframe 에 보이는 말풍선 전부를 analyzer 로 돌려 판정률을 잰다.
// 먼저 src/rules.js, src/analyzer.js 를 같은 iframe 에서 실행해 둬야 한다.
(() => {
  const text = (n) => (n.textContent || '').replace(/\s+/g, ' ').trim();
  const rows = [];
  for (const chat of document.querySelectorAll('.chat')) {
    const s = chat.closest('.swiper-slide'); if (s && !s.classList.contains('swiper-slide-active')) continue;
    let box = chat;
    while (box.parentElement && box.parentElement.querySelectorAll('.chat').length === 1 && !box.parentElement.matches('[data-index], .swiper-slide')) box = box.parentElement;
    const avatar = box.querySelector('img[alt]');
    const clone = chat.cloneNode(true); clone.querySelectorAll('em').forEach((e) => e.remove());
    const m = { speaker: avatar ? avatar.alt : null, narration: [...chat.querySelectorAll('em')].map(text).filter(Boolean), dialogue: [text(clone)].filter(Boolean) };
    if (!m.narration.length && !m.dialogue.length) continue;
    const ev = ZS.analyze(m);
    const tags = [ev.place, ev.time, ev.weather, ...ev.emotions, ...ev.actions].filter(Boolean);
    rows.push({ who: m.speaker || '해설', hit: tags.length > 0, emo: ev.emotions.length + ev.actions.length > 0, tags: tags.join(','), text: (m.narration.join(' / ') + ' | ' + m.dialogue.join(' ')).slice(0, 70) });
  }
  const n = rows.length, hit = rows.filter((r) => r.hit).length, emo = rows.filter((r) => r.emo).length;
  return { bubbles: n, anyHit: hit, emotionOrAction: emo, rate: Math.round(hit / n * 100) + '%', emoRate: Math.round(emo / n * 100) + '%', rows };
})()
