// KOTE 감정 44종(README 순서)을 이 확장의 감정 12종(src/rules.js emotions id)에 잇는 표.
// null 은 무대에서 보여줄 감정이 아니라서 쓰지 않는다 (존경, 기대감, 편안, 깨달음, 안심, 없음 등).
export const KOTE_LABELS = ['불평/불만', '환영/호의', '감동/감탄', '지긋지긋', '고마움', '슬픔', '화남/분노', '존경', '기대감', '우쭐댐/무시함',
  '안타까움/실망', '비장함', '의심/불신', '뿌듯함', '편안/쾌적', '신기함/관심', '아껴주는', '부끄러움', '공포/무서움', '절망',
  '한심함', '역겨움/징그러움', '짜증', '어이없음', '없음', '패배/자기혐오', '귀찮음', '힘듦/지침', '즐거움/신남', '깨달음',
  '죄책감', '증오/혐오', '흐뭇함(귀여움/예쁨)', '당황/난처', '경악', '부담/안_내킴', '서러움', '재미없음', '불쌍함/연민', '놀람',
  '행복', '불안/걱정', '기쁨', '안심/신뢰'];

export const TO_STAGE = {
  '불평/불만': 'angry', '화남/분노': 'angry', '짜증': 'angry', '증오/혐오': 'angry',
  '환영/호의': 'happy', '감동/감탄': 'happy', '고마움': 'happy', '즐거움/신남': 'happy', '행복': 'happy', '기쁨': 'happy',
  '아껴주는': 'love', '흐뭇함(귀여움/예쁨)': 'love',
  '뿌듯함': 'proud', '비장함': 'proud',
  '부끄러움': 'shy',
  '놀람': 'surprise', '경악': 'surprise', '신기함/관심': 'surprise',
  '의심/불신': 'confused', '어이없음': 'confused',
  '당황/난처': 'awkward', '죄책감': 'awkward', '부담/안_내킴': 'awkward',
  '공포/무서움': 'nervous', '불안/걱정': 'nervous',
  '슬픔': 'sad', '안타까움/실망': 'sad', '절망': 'sad', '패배/자기혐오': 'sad', '서러움': 'sad',
  '지긋지긋': 'cold', '우쭐댐/무시함': 'cold', '한심함': 'cold', '귀찮음': 'cold', '재미없음': 'cold',
  '힘듦/지침': 'sleepy',
};

// tsv 한 줄: ID \t 댓글 \t 라벨 번호(쉼표)
export function load(file, fs) {
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => {
    const [id, text, labels] = line.split('\t');
    const ko = (labels || '').split(',').filter(Boolean).map((n) => KOTE_LABELS[+n]);
    const stage = [...new Set(ko.map((l) => TO_STAGE[l]).filter(Boolean))];
    return { id, text: text || '', ko, stage };
  });
}
