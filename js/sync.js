'use strict';
/* Sync between devices through Supabase (plain fetch, no library). Without values in config.js nothing here talks to the internet.
   The device always keeps its own full copy. A sync fetches the online copy, merges both, and stores the result online.
   app.js passes in: snapshot() -> data, merge(data) -> takes in data from another device, clear() -> empties this device, changed() -> redraws. */
window.makeSync = ({prefix = 'jam-study-', snapshot, merge, clear, changed}) => {
  const C = window.JAM_SYNC || {}, url = String(C.url || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), key = String(C.key || '').trim();
  const A = prefix + 'auth', O = prefix + 'own';
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch (e) {} };
  let secret = /^sb_secret_/.test(key); try { secret ||= JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch (e) {}
  const on = !!(url && key) && !secret;
  let state = 'idle', error = '', dirty = false, timer = 0, fails = 0, seen = null, sent = '', running = null, pending = null, at = 0;
  const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => a[0] < b[0] ? -1 : 1)) : v);
  const tell = (s, e = '') => { state = s; error = e; changed(false); };
  class Stop extends Error {}

  async function call(path, {method = 'GET', body, token, headers = {}} = {}) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 20000);
    try {
      r = await fetch(url + path, {method, cache: 'no-store', signal: stop.signal, headers: {apikey: key, ...(token ? {Authorization: 'Bearer ' + token} : {}), ...(body ? {'Content-Type': 'application/json'} : {}), ...headers}, body: body && JSON.stringify(body)});
      const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) {}
      return {status: r.status, ok: r.ok, j};
    } catch (e) { throw new Error('The sync server cannot be reached. Your answers are safe on this device and will be sent later.'); } finally { clearTimeout(t); }
  }
  const session = j => ({access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id, email: j.user.email});

  /* Two tabs must not use the same refresh token at the same time. */
  const lock = f => navigator.locks ? navigator.locks.request(A, f) : f();
  const token = (force = '') => lock(async () => {
    const s = get(A); if (!s) throw new Stop('Sync has stopped. Please sign in again.');
    if (s.access !== force && s.exp - Date.now() > 60000) return s;
    const r = await call('/auth/v1/token?grant_type=refresh_token', {method: 'POST', body: {refresh_token: s.refresh}});
    if (r.ok) { const n = session(r.j); if (get(A)?.id === n.id) put(A, n); return n; }
    if ([400, 401, 403].includes(r.status)) { if (get(A)?.refresh === s.refresh) put(A, null); throw new Stop('Sync has stopped. Please sign in again.'); }
    throw new Error('The sync server has a problem (' + r.status + '). The next try comes by itself.');
  });
  async function rest(path, o) {
    let s = await token(), r = await call('/rest/v1/progress' + path, {...o, token: s.access});
    if (r.status === 401) { s = await token(s.access); r = await call('/rest/v1/progress' + path, {...o, token: s.access}); }
    if (r.ok || r.status === 409) return r;
    if (r.status === 404 || r.status === 403) throw new Error('The table for the progress is missing or locked. Run tools/supabase.sql in Supabase (see README).');
    throw new Error('The sync server has a problem (' + r.status + '). The next try comes by itself.');
  }

  async function once() {
    const me = get(A)?.id, mine = `?user_id=eq.${me}`;
    const same = () => { if (get(A)?.id !== me) throw new Stop('Sync has stopped. Please sign in again.'); };
    for (let i = 0; i < 5; i++) {
      let rev = (await rest(mine + '&select=rev')).j?.[0]?.rev ?? null;
      if (rev !== null && rev !== seen) { const row = (await rest(mine + '&select=rev,data')).j[0]; same(); rev = row.rev; sent = canon(row.data); if (merge(row.data)) changed(true); seen = rev; }
      same(); dirty = false; const data = snapshot(), now = canon(data);
      if (rev !== null && now === sent) return data;
      const r = rev === null
        ? await rest('?select=rev', {method: 'POST', body: {user_id: me, rev: 1, data}, headers: {Prefer: 'return=representation'}})
        : await rest(mine + `&rev=eq.${rev}&select=rev`, {method: 'PATCH', body: {rev: rev + 1, data}, headers: {Prefer: 'return=representation'}});
      if (r.ok && r.j?.length) { seen = r.j[0].rev; sent = now; return data; }
      seen = null; /* another device was faster: fetch again, merge again */
    }
    throw new Error('Several devices are syncing at once. The next try comes by itself.');
  }
  function run() {
    if (!on || !get(A)) return Promise.resolve(false);
    return running ||= (async () => {
      clearTimeout(timer); timer = 0; tell('busy');
      try { const d = await once(), s = get(A); at = Date.now(); fails = 0; if (s) put(O, {id: s.id, email: s.email, at, n: d.log.length}); tell('ok'); return true; }
      catch (e) { dirty = true; tell(e instanceof Stop ? 'out' : 'bad', e.message); if (!(e instanceof Stop)) { fails++; later(Math.min(600, 15 * 2 ** fails) * 1000); } return false; }
      finally { running = null; if (dirty && !timer && get(A)) later(4000); }
    })();
  }
  const later = ms => { clearTimeout(timer); timer = setTimeout(run, ms); };

  async function enter(s) {
    const own = get(O), d = snapshot();
    if (own && own.id !== s.id && (d.log.length || Object.keys(d.done).length || d.tests.length)) { pending = s; tell('mixed'); return; }
    put(A, s); put(O, {id: s.id, email: s.email, at: 0, n: 0}); seen = null; sent = ''; await run();
  }
  const say = r => { const c = r.j?.error_code || r.j?.code || ''; return c === 'invalid_credentials' ? 'Wrong email or password.' : c === 'user_already_exists' || c === 'email_exists' ? 'This email already has an account. Use “Sign in”.' : c === 'weak_password' ? (r.j?.weak_password?.reasons || []).includes('characters') ? 'The password needs a small letter, a capital letter, a number and a symbol such as ! or #.' : (r.j?.weak_password?.reasons || []).includes('pwned') ? 'This password is known from data leaks. Take another one.' : 'This password is too short or too simple. Take a longer one.' : c === 'signup_disabled' ? 'New accounts are switched off. Ask the owner of this website.' : c === 'email_not_confirmed' ? 'This account is not confirmed. Ask the owner of this website (README: switch off “Confirm email”).' : r.status === 429 ? 'Too many tries. Wait a few minutes.' : r.j?.msg || r.j?.message || r.j?.error_description || 'That did not work (' + r.status + ').'; };

  if (on) {
    addEventListener('online', run);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { if (dirty) run(); } else if (Date.now() - at > 30000) run(); });
    /* another tab signed in or out, or emptied this device */
    addEventListener('storage', e => { if (e.key === O && JSON.parse(e.oldValue || '{}')?.id !== JSON.parse(e.newValue || '{}')?.id) location.reload(); else if (e.key === A && !!e.oldValue !== !!e.newValue) { seen = null; tell(e.newValue ? 'ok' : 'idle'); } });
  }
  return {
    on, secret, run,
    touch() { if (!on) return; dirty = true; if (get(A) && !running) later(4000); },
    info: () => ({state, error, user: get(A), own: get(O), pending}),
    async signIn(email, password) { const r = await call('/auth/v1/token?grant_type=password', {method: 'POST', body: {email, password}}); if (!r.ok) throw new Error(say(r)); await enter(session(r.j)); },
    async signUp(email, password) { const r = await call('/auth/v1/signup', {method: 'POST', body: {email, password}}); if (!r.ok) throw new Error(say(r)); if (!r.j?.access_token) throw new Error('Supabase still asks for a confirmation mail. The owner of this website must switch off “Confirm email” (see README).'); await enter(session(r.j)); },
    async password(p) { const s = await token(), r = await call('/auth/v1/user', {method: 'PUT', token: s.access, body: {password: p}}); if (!r.ok) throw new Error(say(r)); },
    async signOut(wipe) {
      if (running) await running;
      if (wipe) { if (!await run() || dirty) throw new Error('Not everything is stored online yet, so nothing was removed. ' + error); }
      const s = get(A); clearTimeout(timer); put(A, null); if (s) call('/auth/v1/logout?scope=local', {method: 'POST', token: s.access}).catch(() => {});
      if (wipe) { await clear(); put(O, null); location.reload(); } else tell('idle');
    },
    async takeOver() { const s = pending; pending = null; await clear(); put(O, {id: s.id, email: s.email, at: 0, n: 0}); put(A, s); location.reload(); },
    cancel() { pending = null; tell('idle'); }
  };
};
