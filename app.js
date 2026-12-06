// 畫面層：只呼叫 RcCalc 算，不自己算指標。
(function () {
  const C = window.RcCalc, D = window.RcData;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = v => (v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toLocaleString('zh-TW'));
  const gapCls = v => (v === null || v === undefined ? '' : v < 0 ? 'neg' : v > 0 ? 'pos' : '');
  const gap = v => `<td class="num ${gapCls(v)}">${v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + fmt(v)}</td>`;
  const td = v => `<td class="num">${fmt(v)}</td>`;
  const ym = d => d.slice(0, 7);

  const CHANNELS = ['104', '1111', '小雞上工', '門市海報', '員工介紹', 'LINE', '其他'];
  const AGES = ['16-19', '20-29', '30-44', '45-54', '55+'];
  const SHIFTS = [['OP', '開店'], ['D', '中班'], ['N', '晚班'], ['CL', '打烊']];
  let data = null, mode = 'month';

  function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 2200); }
  const storeName = s => { const x = data.stores.find(y => y.store === s); return x ? `${x.name}（${x.store}）` : s; };

  // ---------- 登入 ----------
  if (!D.live) $('demoNote').hidden = false;
  $('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    try {
      await D.login($('lgStore').value.trim().toUpperCase(), $('lgPin').value);
      $('login').hidden = true; $('app').hidden = false;
      await reload(); initControls(); renderAll();
    } catch (err) { $('lgMsg').textContent = err.message; }
  });
  $('logout').addEventListener('click', () => { D.logout(); location.reload(); });

  async function reload() {
    const t = C.today();
    data = await D.load(C.addMonths(t, -3), C.monthEnd(C.addMonths(t, 3)));
    const s = D.session();
    $('whoName').textContent = s.admin ? '區主管' : storeName(s.store);
  }

  function fillStores(sel) {
    sel.innerHTML = data.stores.map(s => `<option value="${esc(s.store)}">${esc(s.name)}（${esc(s.store)}）${s.delivery ? '' : '・非外送'}</option>`).join('');
  }

  function initControls() {
    const t = C.today();
    $('dashDate').value = t;
    $('planMonth').value = ym(C.addMonths(t, 2));
    $('moMonth').value = ym(t);
    $('plMonth').value = ym(t);
    const acs = [...new Set(data.stores.map(s => s.ac).filter(Boolean))];
    $('acFilter').innerHTML = '<option value="">全部 AC</option>' + acs.map(a => `<option>${esc(a)}</option>`).join('');
    $('acFilter').hidden = acs.length < 2;
    ['dailyStore', 'moStore', 'plStore'].forEach(id => fillStores($(id)));
  }

  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    [...$('tabs').children].forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tab').forEach(s => (s.hidden = s.id !== 'tab-' + b.dataset.tab));
    renderAll();
  });
  $('mode').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    mode = b.dataset.m; [...$('mode').children].forEach(x => x.classList.toggle('on', x === b)); renderDash();
  });
  ['dashDate', 'planMonth', 'acFilter'].forEach(id => $(id).addEventListener('change', renderDash));
  $('dailyStore').addEventListener('change', renderDaily);
  ['moStore', 'moMonth'].forEach(id => $(id).addEventListener('change', renderMonthly));
  ['plStore', 'plMonth'].forEach(id => $(id).addEventListener('change', renderPlan));

  function renderAll() { renderDash(); renderDaily(); renderMonthly(); renderPlan(); }

  // ---------- 儀表板 ----------
  function renderDash() {
    const d = $('dashDate').value || C.today();
    const p = C.range(mode, d);
    const planMonth = ($('planMonth').value || ym(C.addMonths(d, 2))) + '-01';
    const ac = $('acFilter').value;
    const stores = data.stores.filter(s => !ac || s.ac === ac);
    const rows = stores.map(s => C.storeRow(data, s, p, planMonth));
    const del = rows.filter(r => r.store.delivery), non = rows.filter(r => !r.store.delivery);
    const all = C.total(rows);
    $('periodLabel').textContent = `${p.from === p.to ? p.from : p.from + ' ～ ' + p.to}　計畫月 ${ym(planMonth)}`;

    const k = [['FT 缺口', all.ftGap, true], ['PT 缺口', all.ptGap, true], ['預約面試', all.f.booked], ['錄取', all.f.hired],
      ['待報到', all.f.pending], ['加保完成', all.f.insured], [ym(planMonth) + ' 還差', all.remain]];
    $('kpis').innerHTML = k.map(([n, v, g]) => `<div class="kpi"><b class="${g ? gapCls(v) : ''}">${v === null ? '—' : (g && v > 0 ? '+' : '') + fmt(v)}</b><span>${esc(n)}</span></div>`).join('');

    const head = `<thead><tr><th rowspan="2" class="l">餐廳</th><th colspan="3">FT 月薪</th><th colspan="4">PT（含組長）</th><th colspan="6">招募進度</th><th colspan="3">計畫月 ${esc(ym(planMonth))}</th></tr>
      <tr><th>目標</th><th>實際</th><th>缺口</th><th>目標</th><th>實際</th><th>扣低工</th><th>缺口</th>
      <th>預約</th><th>出席</th><th>錄取</th><th>待報到</th><th>加保</th><th>未報到</th><th>應招</th><th>已錄取</th><th>還差</th></tr></thead>`;
    const line = (label, r, cls) => `<tr class="${cls || ''}"><td class="l">${label}</td>${td(r.ftT)}${td(r.ftA)}${gap(r.ftGap)}${td(r.ptT)}${td(r.ptA)}${td(r.ptNet)}${gap(r.ptGap)}
      ${td(r.f.booked)}${td(r.f.attended)}${td(r.f.hired)}${td(r.f.pending)}${td(r.f.insured)}${td(r.f.noShow)}
      ${td(r.needRecruit)}${td(r.secured)}<td class="num ${r.remain > 0 ? 'neg' : ''}">${fmt(r.remain)}</td></tr>`;
    const storeLine = r => line(`${esc(r.store.name)}<small>${esc(r.store.store)}・${esc(r.store.ac || '')}${r.planSource === '計畫表' ? '・計畫表' : ''}</small>`, r);
    let body = '';
    if (del.length) body += `<tr class="grp"><td colspan="17">995 外送餐廳</td></tr>` + del.map(storeLine).join('') + line('外送小計', C.total(del), 'sub');
    if (non.length) body += `<tr class="grp"><td colspan="17">非外送</td></tr>` + non.map(storeLine).join('') + line('非外送小計', C.total(non), 'sub');
    if (rows.length > 1) body += line('中一區合計', all, 'tot');
    $('dashTable').innerHTML = head + '<tbody>' + body + '</tbody>';

    const cands = data.candidates.filter(c => stores.some(s => s.store === c.store) && c.entry_date >= p.from && c.entry_date <= p.to);
    const mini = list => (list.length ? list.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v}</td></tr>`).join('') : '<tr><td class="empty">—</td></tr>');
    $('byChannel').innerHTML = mini(C.breakdown(cands, 'channel'));
    $('byAge').innerHTML = mini(C.breakdown(cands, 'age_band'));
  }

  // ---------- 每日填報 ----------
  function renderDaily() {
    const s = $('dailyStore').value;
    const list = data.candidates.filter(c => c.store === s && !c.deleted)
      .sort((a, b) => (a.entry_date < b.entry_date ? 1 : -1));
    const head = '<thead><tr><th>登記日</th><th>計畫月</th><th>類別</th><th>班別</th><th>通路</th><th>年齡</th><th>面試日</th><th>出席</th><th>結果</th><th>待繳</th><th>報到</th><th>後續</th><th></th></tr></thead>';
    const yn = v => (v === true ? '是' : v === false ? '否' : '—');
    const sh = v => (SHIFTS.find(x => x[0] === v) || [, '—'])[1];
    $('candTable').innerHTML = head + '<tbody>' + (list.length ? list.map(c => `<tr>
      <td>${esc(c.entry_date)}</td><td>${esc(ym(c.plan_month))}</td><td>${esc(c.emp_type)}・${esc(c.role)}</td><td>${esc(sh(c.shift))}</td>
      <td>${esc(c.channel || '—')}</td><td>${esc(c.age_band || '—')}</td><td>${esc(c.interview_date || '—')}</td><td>${yn(c.attended)}</td>
      <td>${esc(c.result || '—')}</td><td>${esc(c.doc_due_date || '—')}</td><td>${esc(c.start_date || '—')}</td><td>${esc(c.outcome || '—')}</td>
      <td><button class="btn ghost sm" data-edit="${esc(c.id)}">編輯</button></td></tr>`).join('') : '<tr><td colspan="13" class="empty">尚無資料</td></tr>') + '</tbody>';
  }
  $('candTable').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) openCand(data.candidates.find(c => c.id === b.dataset.edit)); });
  $('addCand').addEventListener('click', () => openCand(null));

  const opt = (list, v, blank) => (blank ? `<option value="">${blank}</option>` : '') + list.map(x => {
    const [val, label] = Array.isArray(x) ? x : [x, x];
    return `<option value="${esc(val)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(label)}</option>`;
  }).join('');

  function openCand(c) {
    const t = C.today();
    c = c || { store: $('dailyStore').value, entry_date: t, plan_month: C.addMonths(t, 2), emp_type: 'PT', role: 'Crew', result: '待定', outcome: '處理中' };
    const f = $('candForm');
    f.innerHTML = `<h3>${c.id ? '編輯' : '新增'}應徵者・${esc(storeName(c.store))}</h3>
      <div class="fgrid">
      <label>登記日<input type="date" name="entry_date" value="${esc(c.entry_date)}" required></label>
      <label>補哪個月<input type="month" name="plan_month" value="${esc(ym(c.plan_month))}" required></label>
      <label>PT／FT<select name="emp_type">${opt(['PT', 'FT'], c.emp_type)}</select></label>
      <label>職務<select name="role">${opt([['Crew', '服務員'], ['SL', '組長'], ['MGR', '月薪管理組']], c.role)}</select></label>
      <label>班別<select name="shift">${opt(SHIFTS, c.shift, '—')}</select></label>
      <label>通路<select name="channel">${opt(CHANNELS, c.channel, '—')}</select></label>
      <label>年齡層<select name="age_band">${opt(AGES, c.age_band, '—')}</select></label>
      <label>面試日<input type="date" name="interview_date" value="${esc(c.interview_date || '')}"></label>
      <label>是否出席<select name="attended">${opt([['true', '是'], ['false', '否']], c.attended, '—')}</select></label>
      <label>面試結果<select name="result">${opt(['待定', '錄取', '不錄取', '婉拒'], c.result)}</select></label>
      <label>預計待繳<input type="date" name="doc_due_date" value="${esc(c.doc_due_date || '')}"></label>
      <label>預計報到<input type="date" name="start_date" value="${esc(c.start_date || '')}"></label>
      <label>後續結果<select name="outcome">${opt(['處理中', '加保完成', '未報到'], c.outcome)}</select></label>
      <label>結果日期<input type="date" name="outcome_date" value="${esc(c.outcome_date || '')}"></label>
      <label class="wide">備註（不要填姓名、電話）<input name="note" value="${esc(c.note || '')}" maxlength="100"></label>
      </div>
      <div class="actions">${c.id ? '<button type="button" class="btn ghost danger" id="candDel">刪除</button>' : ''}
      <button type="button" class="btn ghost" id="candCancel">取消</button><button type="submit" class="btn primary">儲存</button></div>`;
    f.onsubmit = async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const row = Object.assign({}, c, v, { plan_month: v.plan_month + '-01', attended: v.attended === '' ? null : v.attended === 'true' });
      for (const k of ['shift', 'channel', 'age_band', 'interview_date', 'doc_due_date', 'start_date', 'outcome_date', 'note']) if (row[k] === '') row[k] = null;
      await save(() => D.saveCandidate(row), '已儲存');
      $('candDlg').close();
    };
    $('candCancel').onclick = () => $('candDlg').close();
    if (c.id) $('candDel').onclick = async () => { if (!confirm('確定刪除這筆？')) return; await save(() => D.saveCandidate(Object.assign({}, c, { deleted: true })), '已刪除'); $('candDlg').close(); };
    $('candDlg').showModal();
  }

  async function save(fn, msg) {
    try { await fn(); await reload(); renderAll(); toast(msg); } catch (err) { toast('失敗：' + err.message); }
  }

  // ---------- 月填報 ----------
  const MO = [['actual_mgr', 'FT 月薪實際人數'], ['actual_sl', '組長實際人數'], ['actual_trainer', '訓練員人數'], ['actual_crew', 'PT 實際人數（含組長、含低工）'],
    ['low_hour', '低工時人數（48 小時以下）'], ['new_pt', 'PT 新進'], ['new_ft', 'FT 新進'], ['resign_pt', 'PT 離職'], ['resign_ft', 'FT 離職']];
  function renderMonthly() {
    const s = $('moStore').value, m = $('moMonth').value + '-01';
    const r = data.monthly.find(x => x.store === s && x.month === m) || {};
    const f = $('moForm');
    f.innerHTML = `<div class="fgrid">${MO.map(([k, l]) => `<label>${l}<input type="number" min="0" step="1" name="${k}" value="${r[k] == null ? '' : r[k]}"></label>`).join('')}
      <label class="wide">缺口說明／支援狀況<input name="note" value="${esc(r.note || '')}" maxlength="200"></label></div>
      <div class="actions"><button type="submit" class="btn primary">儲存</button></div>`;
    f.onsubmit = e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const row = { store: s, month: m, note: v.note || null };
      for (const [k] of MO) row[k] = v[k] === '' ? null : Number(v[k]);
      save(() => D.saveMonthly(row), '月填報已儲存');
    };
  }

  // ---------- 招募計畫 ----------
  const PL = [['sales', '預估營業額'], ['ta', 'TA'], ['tplh', 'TPLH'], ['am_hours', '早班平均工時'], ['pm_hours', '晚班平均工時'], ['am_ratio', '早班營業額比例（例 0.52）'],
    ['open_daily', '每日開店需求人數'], ['close_daily', '每日打烊需求人數'], ['open_days', '開店人員每週上班天數'], ['close_days', '打烊人員每週上班天數']];
  const SH = [['open', '開店'], ['close', '打烊'], ['am', '早班（含開店）'], ['pm', '晚班（含打烊）']];
  const SHF = [['cur', '目前人數'], ['move0', '本月異動'], ['move1', '下月異動'], ['leave0', '本月離職'], ['leave1', '下月離職']];
  function renderPlan() {
    const s = $('plStore').value, m = $('plMonth').value + '-01';
    $('plTarget').textContent = `規劃 ${ym(C.addMonths(m, 2))} 的人力`;
    const p = data.plans.find(x => x.store === s && x.plan_month === m) || { shifts: {} };
    const f = $('plForm');
    f.innerHTML = `<div class="fgrid">${PL.map(([k, l]) => `<label>${l}<input type="number" step="any" min="0" name="${k}" value="${p[k] == null ? '' : p[k]}"></label>`).join('')}</div>
      <table class="mini shifts"><thead><tr><th></th>${SHF.map(x => `<th>${x[1]}</th>`).join('')}</tr></thead><tbody>
      ${SH.map(([k, l]) => `<tr><td>${l}</td>${SHF.map(([q]) => `<td><input type="number" step="any" name="${k}.${q}" value="${(p.shifts[k] || {})[q] == null ? '' : p.shifts[k][q]}"></td>`).join('')}</tr>`).join('')}
      </tbody></table><div class="actions"><button type="submit" class="btn primary">儲存</button></div>`;
    const read = () => {
      const v = Object.fromEntries(new FormData(f));
      const row = { store: s, plan_month: m, shifts: {} };
      for (const [k] of PL) row[k] = v[k] === '' ? null : Number(v[k]);
      for (const [k] of SH) { row.shifts[k] = {}; for (const [q] of SHF) row.shifts[k][q] = v[k + '.' + q] === '' ? null : Number(v[k + '.' + q]); }
      return row;
    };
    const show = () => {
      const r = C.planCalc(read());
      $('plResult').innerHTML = `<h3>試算</h3><table class="mini"><thead><tr><th></th><th>需求人數</th><th>應招募</th></tr></thead><tbody>
        ${SH.map(([k, l]) => `<tr><td>${l}</td>${td(r.need[k])}${td(r.recruit[k])}</tr>`).join('')}
        <tr class="tot"><td>合計（早＋晚）</td>${td(r.needTotal)}${td(r.recruitTotal)}</tr></tbody></table>
        <p class="hint">TC ${fmt(r.tc)}・服務組工時 ${fmt(r.hours)}</p>`;
    };
    f.oninput = show; show();
    f.onsubmit = e => { e.preventDefault(); save(() => D.savePlan(read()), '計畫已儲存'); };
  }
})();
