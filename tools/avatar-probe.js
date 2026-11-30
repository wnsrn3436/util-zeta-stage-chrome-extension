// 채팅 iframe 의 아바타마다 src/avatar.js 로 머리색·옷색·길이를 뽑고, 사진 옆에 색 견본을 붙인 비교 그림을 만든다.
// 먼저 src/avatar.js 를 같은 iframe 에서 실행해 둬야 한다.
(async () => {
  const N = 64, out = [], seen = new Set();
  const sheet = document.createElement('canvas');
  const items = [...document.querySelectorAll('img[alt]')].filter((i) => i.alt && !seen.has(i.alt) && seen.add(i.alt));
  sheet.width = 160; sheet.height = 96 * items.length;
  const sx = sheet.getContext('2d');
  for (let k = 0; k < items.length; k++) {
    const img = items[k];
    const i = new Image(); i.crossOrigin = 'anonymous'; i.src = ZS.bigAvatarUrl(img.src); await i.decode();
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0, N, N);
    const look = ZS.avatarLook(x.getImageData(0, 0, N, N).data, N) || { hair: '#ff00ff', cloth: '#ff00ff', hairLength: '기본 실루엣' };
    out.push({ name: img.alt, ...look, size: i.naturalWidth });
    sx.drawImage(i, 0, 96 * k, 96, 96);
    sx.fillStyle = look.hair; sx.fillRect(100, 96 * k + 8, 52, 36);
    sx.fillStyle = look.cloth; sx.fillRect(100, 96 * k + 52, 52, 36);
  }
  return { out, png: sheet.toDataURL('image/png') };
})()
