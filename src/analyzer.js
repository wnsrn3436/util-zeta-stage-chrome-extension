// 메시지 하나를 읽어 무대 이벤트로 바꾸는 순수 함수.
//
// 입력: { speaker, isUser, narration: string[], dialogue: string[] }
// 출력: { speaker, isUser, place, time, weather, emotions: [...], actions: [...] }
//   - place/time/weather: 이 메시지에서 걸린 것만 id, 없으면 null
//   - emotions/actions: 걸린 항목 id 목록 (중복 없음, 문장 순서)
(function (g) {
  const ZS = (g.ZS = g.ZS || {});

  // 단어 바로 뒤(공백 포함 4글자 안)에 이런 말이 오면 부정으로 보고 건너뛴다.
  // 예: "웃지 않았다", "놀라지 못했다", "화를 내지 않고"
  const NEGATION = /^[^.!?\n]{0,4}?(지\s*않|지\s*못|지는\s*않|없이|말고)/;

  function firstIndex(text, words) {
    // 단어가 처음 나온 위치를 돌려준다. 부정이면 그 다음 위치를 찾는다. 없으면 -1.
    let best = -1;
    for (const w of words) {
      let from = 0;
      for (;;) {
        const i = text.indexOf(w, from);
        if (i < 0) break;
        const tail = text.slice(i + w.length, i + w.length + 8);
        if (!NEGATION.test(tail)) { if (best < 0 || i < best) best = i; break; }
        from = i + w.length;
      }
    }
    return best;
  }

  function lastMatch(text, items) {
    // 가장 뒤에 나온 항목 (장면이 메시지 안에서 바뀌면 마지막 상태가 남는다)
    let pick = null, pos = -1;
    for (const it of items) {
      for (const w of it.words) {
        const i = text.lastIndexOf(w);
        if (i > pos) { pos = i; pick = it.id; }
      }
    }
    return pick;
  }

  function analyze(msg, rules) {
    rules = rules || ZS.RULES;
    const narr = (msg.narration || []).join('\n');
    const dial = (msg.dialogue || []).join('\n');

    const out = {
      speaker: msg.speaker, isUser: !!msg.isUser,
      place: lastMatch(narr, rules.places),
      time: lastMatch(narr, rules.times),
      weather: lastMatch(narr, rules.weathers),
      emotions: [], actions: [],
    };

    const hits = [];
    for (const e of rules.emotions) {
      const a = firstIndex(narr, [...e.words, ...(e.kote || [])]);
      const b = firstIndex(dial, [...e.words, ...(e.dialogueWords || []), ...(e.kote || [])]);
      const pos = a >= 0 ? a : b >= 0 ? 10000 + b : -1;
      if (pos >= 0) hits.push({ kind: 'emotions', id: e.id, pos });
    }
    for (const act of rules.actions) {
      const pos = firstIndex(narr, act.words);
      if (pos >= 0) hits.push({ kind: 'actions', id: act.id, pos });
    }
    hits.sort((x, y) => x.pos - y.pos);
    for (const h of hits) out[h.kind].push(h.id);

    // 지문의 3인칭 대명사. 인물 말풍선의 지문은 대개 그 인물을 가리켜서 외형(성별) 단서로 쓴다.
    const she = (narr.match(/그녀/g) || []).length;
    const he = (narr.match(/(^|[^가-힣])그(는|가|의|를|에게|도|와)(?=[^가-힣]|$)/g) || []).length;
    out.pronoun = she > he ? 'f' : he > she ? 'm' : null;
    return out;
  }

  ZS.analyze = analyze;
})(globalThis);
