export const CF_API_BASE = 'https://codeforces.com/api';

export function mapToObject(map) {
  const out = {};
  if (!(map instanceof Map)) return out;
  map.forEach((v, k) => {
    out[k] = v;
  });
  return out;
}

export function objectToMap(obj) {
  const map = new Map();
  if (!obj || typeof obj !== 'object') return map;
  Object.entries(obj).forEach(([k, v]) => {
    if (typeof v === 'number') map.set(k, v);
  });
  return map;
}

export function rankOf(rating) {
  if (rating == null) return { name: 'unrated', cls: 'rk-newbie' };
  if (rating < 1200) return { name: 'newbie', cls: 'rk-newbie' };
  if (rating < 1400) return { name: 'pupil', cls: 'rk-pupil' };
  if (rating < 1600) return { name: 'specialist', cls: 'rk-specialist' };
  if (rating < 1900) return { name: 'expert', cls: 'rk-expert' };
  if (rating < 2100) return { name: 'candidate master', cls: 'rk-candidate' };
  if (rating < 2400) return { name: 'master', cls: 'rk-master' };
  if (rating < 2600) return { name: 'intl. master', cls: 'rk-gm' };
  if (rating < 3000) return { name: 'grandmaster', cls: 'rk-gm' };
  return { name: 'legendary gm', cls: 'rk-lgm' };
}

export function problemKey(problem) {
  return `${problem.contestId}${problem.index}`;
}
