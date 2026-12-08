// 資料層：有 config 用 Supabase RPC；沒有就是本機示範模式（存在瀏覽器 localStorage）。
(function () {
  const cfg = window.RC_CONFIG || {};
  const live = !!(cfg.url && cfg.anonKey);
  const LS = 'rc-demo-v1';
  let session = null; // {store, pin, stores, admin}

  async function rpc(name, body) {
    const r = await fetch(cfg.url + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const t = await r.text();
    if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) {} throw new Error(m); }
    return t ? JSON.parse(t) : null;
  }

  function demoDb() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS)); } catch (e) {}
    if (!d) { d = JSON.parse(JSON.stringify(window.RC_SEED)); localStorage.setItem(LS, JSON.stringify(d)); }
    return d;
  }
  const demoSave = d => localStorage.setItem(LS, JSON.stringify(d));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  const allowed = s => session && session.stores.includes(s);

  async function login(store, pin) {
    if (live) {
      const r = await rpc('rpc_rc_login', { p_store: store, p_pin: pin });
      session = { store, pin, stores: r.stores, admin: r.admin };
    } else {
      const d = demoDb();
      const all = d.stores.map(s => s.store);
      if (store !== 'ADMIN' && !all.includes(store)) throw new Error('店號或密碼錯誤');
      session = { store, pin, stores: store === 'ADMIN' ? all : [store], admin: store === 'ADMIN' };
    }
    return session;
  }

  async function load(from, to) {
    if (live) return rpc('rpc_rc_load', { p_store: session.store, p_pin: session.pin, p_from: from, p_to: to });
    const d = demoDb();
    const f = x => allowed(x.store);
    return { stores: d.stores.filter(f), targets: d.targets.filter(f), candidates: d.candidates.filter(c => f(c) && !c.deleted),
      monthly: d.monthly.filter(f), plans: d.plans.filter(f), weekly: (d.weekly || []).filter(f) };
  }

  async function saveCandidate(c) {
    if (!allowed(c.store)) throw new Error('不能填寫其他餐廳');
    if (live) return rpc('rpc_rc_save_candidate', { p_store: session.store, p_pin: session.pin, p: c });
    const d = demoDb();
    const i = d.candidates.findIndex(x => x.id === c.id);
    const row = Object.assign({}, c, { id: c.id || uuid(), updated_at: new Date().toISOString() });
    if (i >= 0) d.candidates[i] = row; else d.candidates.push(Object.assign(row, { created_at: row.updated_at }));
    demoSave(d); return row.id;
  }

  async function saveMonthly(m) {
    if (!allowed(m.store)) throw new Error('不能填寫其他餐廳');
    if (live) return rpc('rpc_rc_save_monthly', { p_store: session.store, p_pin: session.pin, p: m });
    const d = demoDb();
    d.monthly = d.monthly.filter(x => !(x.store === m.store && x.month === m.month)).concat([m]);
    demoSave(d);
  }

  async function savePlan(p) {
    if (!allowed(p.store)) throw new Error('不能填寫其他餐廳');
    p.target_month = RcCalc.addMonths(p.plan_month, 2);
    if (live) return rpc('rpc_rc_save_plan', { p_store: session.store, p_pin: session.pin, p });
    const d = demoDb();
    d.plans = d.plans.filter(x => !(x.store === p.store && x.plan_month === p.plan_month)).concat([p]);
    demoSave(d);
  }

  async function saveWeekly(w) {
    if (!allowed(w.store)) throw new Error('不能填寫其他餐廳');
    if (live) return rpc('rpc_rc_save_weekly', { p_store: session.store, p_pin: session.pin, p: w });
    const d = demoDb();
    d.weekly = (d.weekly || []).filter(x => !(x.store === w.store && x.week_start === w.week_start)).concat([w]);
    demoSave(d);
  }

  async function bench(p) {
    if (live) return rpc('rpc_rc_bench', { p_store: session.store, p_pin: session.pin, p: p || null });
    const d = demoDb(); d.bench = d.bench || [];
    if (p) { p.id = p.id || uuid(); d.bench = d.bench.filter(x => x.id !== p.id).concat(p.deleted ? [] : [p]); demoSave(d); }
    return d.bench;
  }

  window.RcData = { bench, live, login, load, saveCandidate, saveMonthly, savePlan, saveWeekly, session: () => session,
    logout: () => { session = null; }, resetDemo: () => localStorage.removeItem(LS) };
})();
