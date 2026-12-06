// 計算層：不碰畫面。缺資料回 null，畫面顯示「—」。
(function () {
  const TZ = 'Asia/Taipei';
  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date());
  const addDays = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const monthStart = d => d.slice(0, 7) + '-01';
  const addMonths = (m, n) => { const t = new Date(m.slice(0, 7) + '-01T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + n); return t.toISOString().slice(0, 10); };
  const monthEnd = m => addDays(addMonths(m, 1), -1);
  const weekStart = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((w + 6) % 7)); };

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

  function funnel(cands) {
    const c = cands.filter(x => !x.deleted);
    return {
      booked: c.filter(x => x.interview_date).length,
      attended: c.filter(x => x.attended === true).length,
      hired: c.filter(x => x.result === '錄取').length,
      pending: c.filter(x => x.result === '錄取' && (!x.outcome || x.outcome === '處理中')).length,
      insured: c.filter(x => x.outcome === '加保完成').length,
      noShow: c.filter(x => x.outcome === '未報到').length,
    };
  }

  // 單店一列
  function storeRow(data, store, period, planMonth) {
    const month = monthStart(period.to);
    const t = targetFor(data.targets, store.store, month);
    const a = actualFor(data.monthly, store.store, month);
    const ftT = t ? num(t.mgr_target) : null, ptT = t ? num(t.crew_target) : null;
    const ftA = a ? num(a.actual_mgr) : null, ptA = a ? num(a.actual_crew) : null;
    const low = a ? num(a.low_hour) : null;
    const inPeriod = data.candidates.filter(c => c.store === store.store && c.entry_date >= period.from && c.entry_date <= period.to);
    const plan = data.plans.find(p => p.store === store.store && p.target_month === planMonth) || null;
    const pc = planCalc(plan);
    const forPlan = data.candidates.filter(c => c.store === store.store && c.plan_month === planMonth && !c.deleted);
    const secured = forPlan.filter(c => c.result === '錄取' && c.outcome !== '未報到').length;
    const ptGap = sub(ptA, ptT);
    const needRecruit = pc && pc.recruitTotal !== null ? pc.recruitTotal : (ptGap === null ? null : Math.max(0, -ptGap));
    return {
      store, ftT, ftA, ftGap: sub(ftA, ftT), ptT, ptA, ptGap, ptNet: sub(ptA, low), low,
      f: funnel(inPeriod), plan: pc, planSource: pc && pc.recruitTotal !== null ? '計畫表' : '配置缺口',
      needRecruit, secured, remain: needRecruit === null ? null : Math.max(0, needRecruit - secured),
    };
  }

  function total(rows) {
    const keys = ['ftT', 'ftA', 'ftGap', 'ptT', 'ptA', 'ptGap', 'ptNet', 'low', 'needRecruit', 'secured', 'remain'];
    const o = { f: {} };
    for (const k of keys) o[k] = sum(rows.map(r => r[k]));
    for (const k of ['booked', 'attended', 'hired', 'pending', 'insured', 'noShow']) o.f[k] = rows.reduce((s, r) => s + r.f[k], 0);
    return o;
  }

  function breakdown(cands, key) {
    const m = {};
    for (const c of cands) if (!c.deleted) { const k = c[key] || '未填'; m[k] = (m[k] || 0) + 1; }
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }

  window.RcCalc = { today, addDays, addMonths, monthStart, monthEnd, weekStart, range, planCalc, storeRow, total, funnel, breakdown, num };
})();
