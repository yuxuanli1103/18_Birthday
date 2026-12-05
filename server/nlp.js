/* nlp.js — the auxiliary read of the user's sentence.
   This runs BEFORE the model call and is handed to it as context only. It is
   deliberately shallow: keyword evidence, not a classifier that pretends to
   know the person. The brief is explicit that the original words must stay the
   primary input and that the model must not infer unstated experiences.

   Chinese has no word boundaries, so matching is done on a curated lexicon of
   substrings rather than on tokens. */

const LEXICON = {
  sentiment: {
    positive: ['希望', '期待', '勇敢', '喜欢', '热爱', '开心', '快乐', '自由', '相信',
      '梦想', '光明', '感谢', '幸运', '美好', '温柔', '成长', '终于', '愿意', '自豪', '骄傲'],
    negative: ['害怕', '恐惧', '焦虑', '迷茫', '孤独', '难过', '遗憾', '后悔', '压力',
      '疲惫', '不安', '担心', '失去', '告别', '舍不得', '辜负', '失败', '无力', '沉重'],
  },
  topic: {
    '成长': ['长大', '成年', '十八', '18', '成长', '成熟', '未来', '以后'],
    '遗憾': ['遗憾', '后悔', '如果', '没能', '错过', '来不及'],
    '友情': ['朋友', '一起', '陪伴', '我们', '伙伴', '同学'],
    '梦想': ['梦想', '想成为', '热爱', '创作', '写', '画', '音乐', '代码', '魔法'],
    '未来': ['未来', '以后', '明天', '将来', '世界', '远方'],
    '告别': ['再见', '告别', '最后', '结束', '离开', '放下'],
  },
};

/** @returns {{sentiment:string, topics:string[], intensity:string, note:string}} */
export function analyse(text) {
  const t = String(text || '');
  if (!t.trim()) {
    return { sentiment: '中性', topics: [], intensity: '低', note: 'no text' };
  }

  let pos = 0, neg = 0;
  for (const w of LEXICON.sentiment.positive) pos += count(t, w);
  for (const w of LEXICON.sentiment.negative) neg += count(t, w);

  const topics = [];
  for (const [topic, words] of Object.entries(LEXICON.topic)) {
    if (words.some(w => t.includes(w))) topics.push(topic);
  }

  let sentiment;
  if (pos && neg) {
    const ratio = Math.min(pos, neg) / Math.max(pos, neg);
    sentiment = ratio > .5 ? '复杂' : pos > neg ? '积极' : '消极';
  } else if (pos) sentiment = '积极';
  else if (neg) sentiment = '消极';
  else sentiment = '中性';

  // intensity: punctuation is a better signal than length for a single sentence
  const marks = (t.match(/[!！?？…]/g) || []).length;
  const raw = pos + neg * .9 + marks * .8 + Math.min(t.length, 200) / 120;
  const intensity = raw >= 4 ? '高' : raw >= 1.6 ? '中' : '低';

  const note = `${sentiment}倾向；主题：${topics.length ? topics.join('、') : '未明确'}；情绪强度：${intensity}`;
  return { sentiment, topics, intensity, note };
}

function count(hay, needle) {
  let n = 0, i = 0;
  while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

/** the short block appended to the user prompt as auxiliary context */
export function contextLine(a) {
  return `[auxiliary reading, for tone only — do not mention it, do not infer anything not stated: ${a.note}]`;
}
