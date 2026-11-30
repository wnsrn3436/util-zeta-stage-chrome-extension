// 채팅 iframe 의 아바타를 96x96 PNG(dataURL)로 꺼낸다 (머리색 추출 확인용).
(async () => {
  const out = [], seen = new Set();
  for (const img of document.querySelectorAll('img[alt]')) {
    if (!img.alt || seen.has(img.alt)) continue; seen.add(img.alt);
    const i = new Image(); i.crossOrigin = 'anonymous'; i.src = img.src; await i.decode();
    const c = document.createElement('canvas'); c.width = c.height = 96;
    c.getContext('2d').drawImage(i, 0, 0, 96, 96);
    out.push({ name: img.alt, src: img.src, natural: i.naturalWidth + 'x' + i.naturalHeight, png: c.toDataURL('image/png') });
  }
  return out;
})()
