// 計算層：不碰畫面。缺資料回 null，畫面顯示「—」。
(function () {
  const TZ = 'Asia/Taipei';
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const monthStart = d => d.slice(0, 7) + '-01';
  const addMonths = (m, n) => { const t = new Date(m.slice(0, 7) + '-01T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };
  const monthEnd = m => addDays(addMonths(m, 1), -1);
  const weekStart = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((w + 6) % 7)); };

  // ISO 週次（與後台相同：以週四判定）
  function week(d) {
    const t = new Date(d + 'T00:00:00Z'); const th = new Date(t); th.setUTCDate(t.getUTCDate() + 3 - ((t.getUTCDay() + 6) % 7));
    const j1 = new Date(Date.UTC(th.getUTCFullYear(), 0, 1));
    return Math.ceil(((th - j1) / 86400000 + 1) / 7);
  }
  function shift(mode, d, dir) {
    if (mode === 'month') return addMonths(d, dir);
    return addDays(d, mode === 'week' ? 7 * dir : dir);
  }
  function label(mode, d) {
    if (mode === 'week') { const f = weekStart(d), e = addDays(f, 6); return `W${String(week(d)).padStart(2, '0')}　${+f.slice(5, 7)}/${+f.slice(8)}～${+e.slice(5, 7)}/${+e.slice(8)}`; }
    if (mode === 'month') return `${d.slice(0, 4)}年${+d.slice(5, 7)}月`;
    return '';
  }

  function range(mode, d) {
    if (mode === 'day') return { from: d, to: d };
    if (mode === 'week') { const f = weekStart(d); return { from: f, to: addDays(f, 6) }; }
    const f = monthStart(d); return { from: f, to: monthEnd(f) };
  }

  const num = v => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  const sum = arr => { const v = arr.map(num).filter(x => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
  const sub = (a, b) => (a === null || b === null ? null : a - b);

  // 目標：取 effective_month <= 指定月的最近一筆
  function targetFor(targets, store, month) {
    return targets.filter(t => t.store === store && t.effective_month <= month)
      .sort((a, b) => (a.effective_month < b.effective_month ? 1 : -1))[0] || null;
  }
  // 實際人數：取 month 以前最近的月填報
  function actualFor(monthly, store, month) {
    return monthly.filter(m => m.store === store && m.month <= month && num(m.actual_crew) !== null)
      .sort((a, b) => (a.month < b.month ? 1 : -1))[0] || null;
  }

  // 招募計畫表算法（統一版）：應招募＝max(0, 需求−目前＋本月與下月異動＋離職)
  function planCalc(p) {
    if (!p) return null;
    const sales = num(p.sales), ta = num(p.ta), tplh = num(p.tplh);
    const tc = sales !== null && ta ? sales / ta : null;
    const hours = tc !== null && tplh ? Math.floor(tc / tplh) : null;
    const amR = num(p.am_ratio), pmR = amR === null ? null : 1 - amR;
    const need = {
      open: num(p.open_daily) !== null && num(p.open_days) ? num(p.open_daily) * 7 / num(p.open_days) : null,
      close: num(p.close_daily) !== null && num(p.close_days) ? num(p.close_daily) * 7 / num(p.close_days) : null,
      am: hours !== null && num(p.am_hours) && amR !== null ? hours * amR / num(p.am_hours) : null,
      pm: hours !== null && num(p.pm_hours) && pmR !== null ? hours * pmR / num(p.pm_hours) : null,
    };
    const sh = p.shifts || {};
    const recruit = {};
    for (const k of ['open', 'close', 'am', 'pm']) {
      const s = sh[k] || {};
      const cur = num(s.cur);
      if (need[k] === null || cur === null) { recruit[k] = null; continue; }
      const extra = (num(s.move0) || 0) + (num(s.move1) || 0) + (num(s.leave0) || 0) + (num(s.leave1) || 0);
      recruit[k] = Math.max(0, need[k] - cur + extra);
    }
    const total = need.am === null || need.pm === null ? null : need.am + need.pm;
    const rTotal = recruit.am === null || recruit.pm === null ? null : recruit.am + recruit.pm;
    return { tc, hours, need, needTotal: total, recruit, recruitTotal: rTotal === null ? null : Math.ceil(rTotal - 1e-9) };
  }

  const docsDone = c => c.doc_basic && c.doc_health && c.doc_bank;
  // 已面試＝面試日已到；待繳＝錄取且三項資料未齊、尚未有結果；已加保＝任職同意書已簽署
  function funnel(cands, today) {
    const c = cands.filter(x => !x.deleted);
    return {
      interviewed: c.filter(x => x.interview_date && x.interview_date <= today).length,
      hired: c.filter(x => x.result === '錄取').length,
      pending: c.filter(x => x.result === '錄取' && !docsDone(x) && (!x.outcome || x.outcome === '處理中')).length,
      insured: c.filter(x => x.outcome === '任職同意書已簽署').length,
      noShow: c.filter(x => x.outcome === '未報到').length,
    };
  }
  // 低工時保底：低工時中 2 人不扣
  const lowDeduct = low => (low === null ? null : Math.max(0, low - 2));
  const rate = (a, t) => (a === null || !t ? null : a / t);

  // 單店一列。useMonth＝使用月（計畫月＋2）
  function storeRow(data, store, period, useMonth) {
    const month = monthStart(period.to), t0 = today();
    const t = targetFor(data.targets, store.store, month);
    const a = actualFor(data.monthly, store.store, month);
    const ftT = t ? num(t.mgr_target) : null, ptT = t ? num(t.crew_target) : null;
    const ftA = a ? num(a.actual_mgr) : null, ptA = a ? num(a.actual_crew) : null;
    const low = a ? num(a.low_hour) : null;
    const ptNet = ptA === null ? null : ptA - (lowDeduct(low) || 0);
    const mine = data.candidates.filter(c => c.store === store.store && !c.deleted);
    const inPeriod = mine.filter(c => c.interview_date && c.interview_date >= period.from && c.interview_date <= period.to);
    const plan = data.plans.find(p => p.store === store.store && p.target_month === useMonth) || null;
    const pc = planCalc(plan);
    const forUse = mine.filter(c => c.result === '錄取' && c.outcome !== '未報到' && c.start_date && monthStart(c.start_date) === useMonth);
    const securedBy = k => forUse.filter(c => c.shift === k).length;
    const ptGap = sub(ptNet, ptT);
    const need = pc && pc.recruitTotal !== null ? pc.recruitTotal : (ptGap === null ? null : Math.max(0, -ptGap));
    const am = pc && pc.recruit.am !== null ? Math.max(0, Math.ceil(pc.recruit.am - 1e-9) - securedBy('AM')) : null;
    const pm = pc && pc.recruit.pm !== null ? Math.max(0, Math.ceil(pc.recruit.pm - 1e-9) - securedBy('PM')) : null;
    const slT = t ? num(t.sl_target) : null, slA = a ? num(a.actual_sl) : null;
    const trT = t ? num(t.trainer_target) : null, trA = a ? num(a.actual_trainer) : null;
    const mm = data.monthly.find(m => m.store === store.store && m.month === month) || {};
    const newN = sum([mm.new_pt, mm.new_ft]), resignN = sum([mm.resign_pt, mm.resign_ft]);
    return {
      slT, slA, slGap: sub(slA, slT), slRate: rate(slA, slT), trT, trA, trRate: rate(trA, trT), newN, resignN,
      store, ftT, ftA, ftGap: sub(ftA, ftT), ftRate: rate(ftA, ftT), ptT, ptA, low, ptNet, ptGap, ptRate: rate(ptNet, ptT),
      f: funnel(inPeriod, t0), pendingNow: funnel(mine, t0).pending,
      plan: pc, planSource: pc && pc.recruitTotal !== null ? '計畫表' : '配置缺口',
      need, secured: forUse.length, remain: need === null ? null : Math.max(0, need - forUse.length), am, pm,
    };
  }

  function total(rows) {
    const keys = ['ftT', 'ftA', 'ftGap', 'ptT', 'ptA', 'low', 'ptNet', 'ptGap', 'need', 'secured', 'remain', 'am', 'pm', 'pendingNow', 'slT', 'slA', 'slGap', 'trT', 'trA', 'newN', 'resignN'];
    const o = { f: {} };
    for (const k of keys) o[k] = sum(rows.map(r => r[k]));
    o.ftRate = rate(o.ftA, o.ftT); o.ptRate = rate(o.ptNet, o.ptT); o.slRate = rate(o.slA, o.slT); o.trRate = rate(o.trA, o.trT);
    for (const k of ['interviewed', 'hired', 'pending', 'insured', 'noShow']) o.f[k] = rows.reduce((s, r) => s + r.f[k], 0);
    return o;
  }

  function breakdown(cands, key) {
    const m = {};
    for (const c of cands) if (!c.deleted) { const k = c[key] || '未填'; m[k] = (m[k] || 0) + 1; }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  window.RcCalc = { today, addDays, addMonths, monthStart, monthEnd, weekStart, week, shift, label, range, planCalc, storeRow, total, funnel, breakdown, num };
})();
