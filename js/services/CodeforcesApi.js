import { CF_API_BASE } from '../core/helpers.js';

export class CodeforcesApi {
  async apiFetch(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Network error (${res.status})`);
    const json = await res.json();
    if (json.status !== 'OK') throw new Error(json.comment || 'API error');
    return json.result;
  }

  async getProblemSet() {
    const key = 'cf_ps_v3';
    try {
      const cached = sessionStorage.getItem(key);
      if (cached) return JSON.parse(cached);
    } catch {}

    const data = await this.apiFetch(`${CF_API_BASE}/problemset.problems`);
    const list = data.problems.filter((problem) => problem.rating);

    try {
      sessionStorage.setItem(key, JSON.stringify(list));
    } catch {}

    return list;
  }

  async getUserInfo(handle) {
    const result = await this.apiFetch(`${CF_API_BASE}/user.info?handles=${encodeURIComponent(handle)}`);
    return result[0];
  }

  async getUserStatus(handle) {
    return this.apiFetch(`${CF_API_BASE}/user.status?handle=${encodeURIComponent(handle)}&from=1&count=10000`);
  }

  async getUserRating(handle) {
    try {
      return await this.apiFetch(`${CF_API_BASE}/user.rating?handle=${encodeURIComponent(handle)}`);
    } catch {
      return [];
    }
  }
}
