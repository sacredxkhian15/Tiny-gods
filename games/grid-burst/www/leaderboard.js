/* Shared leaderboard over the Firebase Realtime Database REST API.
   Leave URL empty to show only this phone's best. */
const LEADERBOARD_URL = ''; // <<< PASTE DATABASE URL HERE, e.g. https://your-project-default-rtdb.firebaseio.com

const Board = (() => {
  const base = LEADERBOARD_URL.replace(/\/+$/, '');
  const get = (k, d) => { try { return localStorage.getItem('bb_' + k) ?? d; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem('bb_' + k, v); } catch (e) {} };
  let id = get('playerId', '');
  if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); set('playerId', id); }
  const name = () => get('name', '');
  const setName = n => set('name', n.trim().slice(0, 12));
  async function request(path, options) {
    const r = await fetch(base + path, { ...options, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }
  async function submit(score) {
    if (!base || !name() || !(score > 0)) return;
    await request(`/scores/${id}.json`, { method: 'PUT', body: JSON.stringify({ name: name(), score }) });
  }
  async function top() {
    const data = await request('/scores.json?orderBy="score"&limitToLast=20');
    return Object.entries(data || {}).map(([key, v]) => ({ ...v, me: key === id })).sort((a, b) => b.score - a.score);
  }
  return { online: !!base, name, setName, submit, top };
})();
