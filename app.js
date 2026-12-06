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
    $('benchTab').hidden = !s.admin;
    $('whoName').textContent = s.admin ? '區主管' : storeName(s.store);
  }

  const pick = id => $(id).dataset.v || '';
  function setPicker(el, items, v) {
    el.dataset.v = v;
    el.innerHTML = items.map(([val, label]) => `<button type="button" data-v="${esc(val)}" class="${String(val) === String(v) ? 'on' : ''}">${esc(label)}</button>`).join('');
  }
  // 月份前後切換（與後台相同），min/max 為可選範圍
  function monthNav(el, min, max, v) {
    const draw = () => {
      const m = el.dataset.v + '-01';
      el.innerHTML = `<button type="button" class="btn sm" data-d="-1" ${el.dataset.v <= min ? 'disabled' : ''}>‹</button><span>${C.label('month', m)}</span><button type="button" class="btn sm" data-d="1" ${el.dataset.v >= max ? 'disabled' : ''}>›</button>`;
    };
    el.dataset.v = v; draw();
    el.onclick = e => {
      const b = e.target.closest('[data-d]'); if (!b || b.disabled) return;
      el.dataset.v = ym(C.addMonths(el.dataset.v + '-01', +b.dataset.d)); draw();
      el.dispatchEvent(new Event('change'));
    };
  }
  // 分層選店：平常只顯示目前餐廳，點「換店」才展開 AC → 餐廳
  function fillStores(el) {
    const acs = [...new Set(data.stores.map(s => s.ac || '其他'))];
    let open = false;
    const draw = (ac, store) => {
      const list = data.stores.filter(s => (s.ac || '其他') === ac);
      el.dataset.v = store; el.dataset.ac = ac;
      const cur = data.stores.find(s => s.store === store) || {};
      el.innerHTML = `<button type="button" class="storebtn${open ? ' open' : ''}"><b>${esc(cur.name || '—')}</b><small>${esc(cur.ac || '')}</small><span>${open ? '收合' : '換店'}</span></button>`
        + `<div class="spanel"${open ? '' : ' hidden'}>`
        + (acs.length > 1 ? `<div class="chips acrow">${acs.map(a => `<button type="button" data-v="${esc(a)}" class="${a === ac ? 'on' : ''}">${esc(a)}</button>`).join('')}</div>` : '')
        + `<div class="chips storerow">${list.map(s => `<button type="button" data-v="${esc(s.store)}" class="${s.store === store ? 'on' : ''}">${esc(s.name)}</button>`).join('')}</div></div>`;
    };
    const first = data.stores.find(s => (s.ac || '其他') === acs[0]);
    draw(acs[0], first ? first.store : '');
    el.selectStore = st => { const x = data.stores.find(y => y.store === st); if (x) { open = false; draw(x.ac || '其他', st); el.dispatchEvent(new Event('change')); } };
    el.hidden = data.stores.length < 2;
    el.addEventListener('click', e => { if (e.target.closest('.storebtn')) { open = !open; draw(el.dataset.ac, el.dataset.v); } });
    el.addEventListener('change', e => {
      if (e.target.classList.contains('acrow')) { e.stopPropagation(); open = true; draw(e.target.dataset.v, el.dataset.v); }
      else if (e.target.classList.contains('storerow')) { open = false; draw(el.dataset.ac, e.target.dataset.v); }
    }, true);
  }
  // 點選按鈕：取代下拉選單
  document.addEventListener('click', e => {
    const b = e.target.closest('.chips button'); if (!b) return;
    const box = b.parentElement, multiOff = box.dataset.blank === '1' && b.classList.contains('on');
    [...box.children].forEach(x => x.classList.toggle('on', x === b && !multiOff));
    const v = multiOff ? '' : b.dataset.v;
    box.dataset.v = v;
    const hid = box.nextElementSibling;
    if (hid && hid.type === 'hidden') { hid.value = v; hid.dispatchEvent(new Event('input', { bubbles: true })); }
    box.dispatchEvent(new Event('change', { bubbles: true }));
  });

  function initControls() {
    const t = C.today();
    $('dashDate').value = t;
    monthNav($('moMonth'), ym(C.addMonths(t, -6)), ym(C.addMonths(t, -1)), ym(C.addMonths(t, -1)));
    monthNav($('plMonth'), ym(C.addMonths(t, -1)), ym(C.addMonths(t, 2)), ym(C.addMonths(t, 1)));
    $('dDate').value = t;
    const acs = [...new Set(data.stores.map(s => s.ac).filter(Boolean))];
    setPicker($('acFilter'), [['', '全部']].concat(acs.map(a => [a, a])), '');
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
  const moveP = dir => { $('dashDate').value = dir ? C.shift(mode, $('dashDate').value || C.today(), dir) : C.today(); renderDash(); };
  $('prevP').onclick = () => moveP(-1); $('nextP').onclick = () => moveP(1); $('todayP').onclick = () => moveP(0);
  ['dashDate', 'acFilter'].forEach(id => $(id).addEventListener('change', renderDash));
  $('dailyStore').addEventListener('change', renderDaily);
  ['moStore', 'moMonth'].forEach(id => $(id).addEventListener('change', renderMonthly));
  ['plStore', 'plMonth'].forEach(id => $(id).addEventListener('change', renderPlan));

  function renderAll() { renderRemind(); renderDash(); renderDaily(); renderMonthly(); renderPlan(); if (D.session().admin) renderBench(); }

  // ---------- 已填／未填餐廳 ----------
  function renderStatus(boxId, pickerId, isDone) {
    const box = $(boxId);
    if (data.stores.length < 2) { box.innerHTML = ''; return; }
    const done = data.stores.filter(isDone), todo = data.stores.filter(s => !isDone(s));
    const names = list => list.map(s => `<button type="button" data-st="${esc(s.store)}">${esc(s.name)}</button>`).join('');
    // 預設收合，只顯示家數；點了才展開店名
    const open = box.dataset.open || '';
    const row = (cls, key, label, list) => `<div class="st ${cls}"><button type="button" class="sthead" data-k="${key}"><b>${label} ${list.length} 家</b><span>${list.length ? (open === key ? '收合' : '看名單') : ''}</span></button>${open === key && list.length ? `<div class="stlist">${names(list)}</div>` : ''}</div>`;
    box.innerHTML = row('todo', 'todo', '未填', todo) + row('done', 'done', '已填', done);
    box.onclick = e => {
      const h = e.target.closest('.sthead'); if (h) { box.dataset.open = open === h.dataset.k ? '' : h.dataset.k; renderStatus(boxId, pickerId, isDone); return; }
      const b = e.target.closest('[data-st]'); if (b) { box.dataset.open = ''; $(pickerId).selectStore(b.dataset.st); }
    };
  }

  // ---------- 填寫提醒 ----------
  function renderRemind() {
    const t = C.today(), day = Number(t.slice(8, 10)), cm = Number(t.slice(5, 7));
    const last = C.addMonths(t, -1), next = C.addMonths(t, 1);
    const ids = data.stores.map(s => s.store), one = ids.length === 1;
    const noMo = ids.filter(id => !data.monthly.some(m => m.store === id && m.month === last && m.actual_crew != null)).length;
    const noPl = ids.filter(id => !data.plans.some(p => p.store === id && p.plan_month === next)).length;
    const item = (label, due, dueDay, missing) => {
      const done = missing === 0, late = !done && day > dueDay;
      const st = done ? '✓' : late ? (one ? '逾期' : `${missing} 家逾期`) : (one ? `${due} 前` : `${missing} 家未填　${due} 前`);
      return `<span class="${done ? 'ok' : late ? 'late' : 'todo'}">${label}　${st}</span>`;
    };
    $('remind').innerHTML = item(`${+last.slice(5, 7)}月填報`, `${cm}/5`, 5, noMo) + item(`${+next.slice(5, 7)}月計畫`, `${cm}/20`, 20, noPl);
  }

  // ---------- Bench 名單（區主管） ----------
  const BK = {
    MT: [['promo_month', '升實襄月份']],
    AM: [['course_date', '服務組訓練課上課日期'], ['promo_month', '升副理評估月份'], ['hic', 'HIC']],
    RGM: [['grade', '職級'], ['lead_since', '開始帶店時間'], ['course_date', '副理進階課上課日期'], ['review', '人評會評估月份']],
  };
  let bench = [], benchKind = 'MT';
  async function renderBench(reload) {
    if (reload || !bench.length) { try { bench = await D.bench(); } catch (e) { toast(e.message); } }
    setPicker($('benchKind'), [['MT', 'MT'], ['AM', 'AM'], ['RGM', 'RGM']], benchKind);
    const cols = BK[benchKind], list = bench.filter(b => b.kind === benchKind);
    $('benchTable').innerHTML = `<thead><tr><th>區域</th><th>餐廳</th><th class="l">姓名</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>備註</th><th></th></tr></thead><tbody>`
      + (list.length ? list.map(b => `<tr><td>${esc(b.area || '—')}</td><td>${esc(b.store || '—')}</td><td class="l">${esc(b.name)}</td>${cols.map(c => `<td>${esc(b[c[0]] || '—')}</td>`).join('')}
      <td>${esc(b.note || '')}</td><td><button class="btn ghost sm" data-bench="${esc(b.id)}">編輯</button></td></tr>`).join('') : `<tr><td colspan="${cols.length + 5}" class="empty">尚無資料</td></tr>`) + '</tbody>';
  }
  $('benchKind').addEventListener('change', () => { benchKind = pick('benchKind'); renderBench(); });
  $('benchTable').addEventListener('click', e => { const b = e.target.closest('[data-bench]'); if (b) openBench(bench.find(x => x.id === b.dataset.bench)); });
  $('addBench').addEventListener('click', () => openBench({ kind: benchKind, area: 'C1' }));
  function openBench(b) {
    const f = $('benchForm'), cols = BK[b.kind];
    const fld = ([k, l]) => k === 'grade' ? `<label>${l}${chips('grade', ['ARGM', 'AM', 'AAM'], b.grade, true)}</label>` : `<label>${l}<input name="${k}" value="${esc(b[k] || '')}"></label>`;
    f.innerHTML = `<h3>${b.id ? '編輯' : '新增'} ${esc(b.kind)}</h3><div class="fgrid">
      <label>區域<input name="area" value="${esc(b.area || '')}"></label><label>餐廳<input name="store" value="${esc(b.store || '')}"></label>
      <label>姓名<input name="name" value="${esc(b.name || '')}" required></label>${cols.map(fld).join('')}
      <label class="wide">備註<input name="note" value="${esc(b.note || '')}"></label></div>
      <div class="actions">${b.id ? '<button type="button" class="btn ghost danger" id="benchDel">刪除</button>' : ''}<button type="button" class="btn ghost" id="benchCancel">取消</button><button type="submit" class="btn primary">儲存</button></div>`;
    const go = async row => { try { bench = await D.bench(row); renderBench(); toast('已儲存'); $('benchDlg').close(); } catch (e) { toast('失敗：' + e.message); } };
    f.onsubmit = e => { e.preventDefault(); go(Object.assign({}, b, Object.fromEntries(new FormData(f)))); };
    $('benchCancel').onclick = () => $('benchDlg').close();
    if (b.id) $('benchDel').onclick = () => { if (confirm('確定刪除？')) go(Object.assign({}, b, { deleted: true })); };
    $('benchDlg').showModal();
  }

  // ---------- 儀表板 ----------
  const pct = v => (v === null || v === undefined ? '—' : Math.round(v * 100) + '%');
  function renderDash() {
    const d = $('dashDate').value || C.today();
    const p = C.range(mode, d);
    $('dashDate').hidden = mode !== 'day'; $('pLabel').hidden = mode === 'day'; $('pLabel').textContent = C.label(mode, d);
    const useMonth = C.addMonths(C.monthStart(p.to), 1); // 這期間招募的人，下個月上班
    const ac = pick('acFilter');
    const stores = data.stores.filter(s => !ac || s.ac === ac);
    const rows = stores.map(s => C.storeRow(data, s, p, useMonth));
    const all = C.total(rows);
    $('periodLabel').textContent = `缺人看 ${Number(useMonth.slice(5, 7))} 月`;

    const k = [[ym(useMonth) + ' 缺人', all.remain, 'neg'], ['缺早班', all.am, 'neg'], ['缺晚班', all.pm, 'neg'], ['已面試', all.f.interviewed],
      ['待繳', all.pendingNow], ['已加保', all.f.insured], ['PT 配置率', all.ptRate, 'pct'], ['組長達成率', all.slRate, 'pct'], ['FT 配置率', all.ftRate, 'pct']];
    $('kpis').innerHTML = k.map(([n, v, t]) => `<div class="kpi"><b class="${t === 'neg' && v > 0 ? 'neg' : ''}">${t === 'pct' ? pct(v) : fmt(v)}</b><span>${esc(n)}</span></div>`).join('');

    const head = `<thead><tr><th rowspan="2" class="l">餐廳</th><th colspan="4">缺人（${esc(ym(useMonth))}）</th><th colspan="4">招募進度</th>
      <th colspan="5">PT（含組長）</th><th colspan="3">組長</th><th colspan="3">訓練員</th><th colspan="3">FT 月薪</th><th colspan="2">當月</th></tr>
      <tr><th>還差</th><th>早班</th><th>晚班</th><th>已錄取</th><th>已面試</th><th>待繳</th><th>已加保</th><th>未報到</th>
      <th>目標</th><th>實際</th><th>低工時</th><th>配置率</th><th>缺口</th><th>目標</th><th>實際</th><th>達成率</th>
      <th>目標</th><th>實際</th><th>達成率</th><th>目標</th><th>實際</th><th>配置率</th><th>新進</th><th>離職</th></tr></thead>`;
    const line = (label, r, cls) => `<tr class="${cls || ''}"><td class="l">${label}</td>
      <td class="num ${r.remain > 0 ? 'neg' : ''}">${fmt(r.remain)}</td>${td(r.am)}${td(r.pm)}${td(r.secured)}
      ${td(r.f.interviewed)}${td(r.pendingNow)}${td(r.f.insured)}${td(r.f.noShow)}
      ${td(r.ptT)}${td(r.ptA)}${td(r.low)}<td class="num">${pct(r.ptRate)}</td>${gap(r.ptGap)}
      ${td(r.slT)}${td(r.slA)}<td class="num">${pct(r.slRate)}</td>${td(r.trT)}${td(r.trA)}<td class="num">${pct(r.trRate)}</td>
      ${td(r.ftT)}${td(r.ftA)}<td class="num">${pct(r.ftRate)}</td>${td(r.newN)}${td(r.resignN)}</tr>`;
    const storeLine = r => line(`${esc(r.store.name)}<small>${esc(r.store.store)}・${esc(r.store.ac || '')}${r.planSource === '計畫表' ? '・計畫表' : ''}</small>`, r);
    let body = '';
    const acs = [...new Set(stores.map(s => s.ac))];
    for (const a of acs) {
      const g = rows.filter(r => r.store.ac === a);
      body += g.map(storeLine).join('') + (acs.length > 1 ? line(esc(a) + ' 小計', C.total(g), 'sub') : '');
    }
    if (rows.length > 1) body += line('中一區合計', all, 'tot');
    $('dashTable').innerHTML = head + '<tbody>' + body + '</tbody>';
    // 手機：一店一張卡，不用左右滑
    const cell = (n, v, neg) => `<div><b class="${neg ? 'neg' : ''}">${v}</b><span>${n}</span></div>`;
    const card = (title, sub, r, cls) => `<article class="scard ${cls || ''}"><header><div><h4>${title}</h4>${sub ? `<small>${sub}</small>` : ''}</div>
      <div class="big ${r.remain > 0 ? 'neg' : ''}"><b>${fmt(r.remain)}</b><span>還差</span></div></header>
      <div class="sgrid">${cell('早班', fmt(r.am), r.am > 0)}${cell('晚班', fmt(r.pm), r.pm > 0)}${cell('已錄取', fmt(r.secured))}${cell('已面試', fmt(r.f.interviewed))}
      ${cell('待繳', fmt(r.pendingNow))}${cell('已加保', fmt(r.f.insured))}${cell('新進', fmt(r.newN))}${cell('離職', fmt(r.resignN))}
      ${cell('PT 配置', pct(r.ptRate), r.ptRate !== null && r.ptRate < 1)}${cell('組長', pct(r.slRate), r.slRate !== null && r.slRate < 1)}${cell('訓練員', pct(r.trRate), r.trRate !== null && r.trRate < 1)}${cell('FT', pct(r.ftRate), r.ftRate !== null && r.ftRate < 1)}</div></article>`;
    let cards = '';
    for (const a of acs) {
      const g = rows.filter(r => r.store.ac === a);
      if (acs.length > 1) cards += `<h3 class="cgrp">${esc(a)}</h3>`;
      cards += g.map(r => card(esc(r.store.name), `${esc(r.store.store)}${r.planSource === '計畫表' ? '　計畫表' : ''}`, r)).join('');
      if (acs.length > 1) cards += card(esc(a) + ' 小計', '', C.total(g), 'sub');
    }
    if (rows.length > 1) cards += card('中一區合計', '', all, 'tot');
    $('dashCards').innerHTML = cards;
  }

  // ---------- 每日面試登錄 ----------
  const SH2 = [['AM', '早班'], ['PM', '晚班']];
  const shiftName = v => (SH2.find(x => x[0] === v) || [, '—'])[1];
  const docMark = c => ['doc_basic', 'doc_health', 'doc_bank'].map(k => (c[k] ? '✓' : '—')).join(' ');
  let dMode = 'all';
  $('dMode').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    dMode = b.dataset.m; [...$('dMode').children].forEach(x => x.classList.toggle('on', x === b)); renderDaily();
  });
  const dMove = dir => { $('dDate').value = dir ? C.shift(dMode, $('dDate').value || C.today(), dir) : C.today(); renderDaily(); };
  $('dPrev').onclick = () => dMove(-1); $('dNext').onclick = () => dMove(1); $('dToday').onclick = () => dMove(0);
  $('dDate').addEventListener('change', renderDaily);
  function renderDaily() {
    const s = pick('dailyStore');
    const d = $('dDate').value || C.today(), p = dMode === 'all' ? null : C.range(dMode, d);
    $('dNav').hidden = !p; $('dDate').hidden = dMode !== 'day'; $('dLabel').hidden = dMode === 'day'; $('dLabel').textContent = p ? C.label(dMode, d) : '';
    const inP = c => { const x = c.interview_date || c.entry_date; return !p || (x && x >= p.from && x <= p.to); };
    const list = data.candidates.filter(c => c.store === s && !c.deleted && inP(c))
      .sort((a, b) => ((a.interview_date || a.entry_date) < (b.interview_date || b.entry_date) ? 1 : -1));
    const head = '<thead><tr><th class="l">姓名</th><th>電話</th><th>面試日</th><th>類別</th><th>班別</th><th>錄取</th><th>生效日</th><th>基本／體檢／銀行</th><th>後續</th><th></th></tr></thead>';
    $('candTable').innerHTML = head + '<tbody>' + (list.length ? list.map(c => `<tr>
      <td class="l">${esc(c.name || '—')}</td><td>${esc(c.phone || '—')}</td><td>${esc(c.interview_date || '—')}</td><td>${esc(c.emp_type)}</td>
      <td>${esc(shiftName(c.shift))}</td><td>${esc(c.result || '—')}</td><td>${esc(c.start_date || '—')}</td><td>${docMark(c)}</td>
      <td>${esc(c.outcome || '—')}</td><td><button class="btn ghost sm" data-edit="${esc(c.id)}">編輯</button></td></tr>`).join('')
      : '<tr><td colspan="10" class="empty">尚無資料</td></tr>') + '</tbody>';
    $('candCards').innerHTML = list.length ? list.map(c => `<article class="scard ccard" data-edit="${esc(c.id)}"><header><div><h4>${esc(c.name || '—')}</h4><small>${esc(c.phone || '')}</small></div>
      <div class="tag ${c.result === '錄取' ? 'ok' : ''}">${esc(c.result || '未定')}</div></header>
      <div class="kv"><span>面試 ${esc(c.interview_date || '—')}</span><span>${esc(c.emp_type)}　${esc(shiftName(c.shift))}</span><span>生效 ${esc(c.start_date || '—')}</span>
      <span>資料 ${docMark(c)}</span><span>${esc(c.outcome || '—')}</span></div></article>`).join('') : '<p class="empty">尚無資料</p>';
  }
  $('candCards').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) openCand(data.candidates.find(c => c.id === b.dataset.edit)); });
  $('candTable').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) openCand(data.candidates.find(c => c.id === b.dataset.edit)); });
  $('addCand').addEventListener('click', () => openCand(null));

  const chips = (name, list, v, blank) => {
    const items = list.map(x => (Array.isArray(x) ? x : [x, x]));
    const cur = v === null || v === undefined ? '' : String(v);
    return `<div class="chips" data-blank="${blank ? 1 : 0}" data-v="${esc(cur)}">${items.map(([val, label]) =>
      `<button type="button" data-v="${esc(val)}" class="${cur === String(val) ? 'on' : ''}">${esc(label)}</button>`).join('')}</div><input type="hidden" name="${name}" value="${esc(cur)}">`;
  };
  const toggle = (name, label, on) => `<div class="chips" data-blank="1" data-v="${on ? 'true' : ''}"><button type="button" data-v="true" class="${on ? 'on' : ''}">${label}</button></div><input type="hidden" name="${name}" value="${on ? 'true' : ''}">`;

  function openCand(c) {
    const t = C.today();
    c = c || { store: pick('dailyStore'), entry_date: t, interview_date: t, emp_type: 'PT', result: null, outcome: '處理中' };
    const f = $('candForm');
    f.innerHTML = `<h3>${c.id ? '編輯' : '新增'}面試・${esc(storeName(c.store))}</h3>
      <div class="fgrid">
      <label>姓名<input name="name" value="${esc(c.name || '')}" maxlength="20" required></label>
      <label>電話<input name="phone" type="tel" value="${esc(c.phone || '')}" maxlength="20"></label>
      <label>面試日期<input type="date" name="interview_date" value="${esc(c.interview_date || '')}" required></label>
      <label>PT／FT${chips('emp_type', ['PT', 'FT'], c.emp_type)}</label>
      <label>班別${chips('shift', SH2, c.shift, true)}</label>
      <label>是否錄取${chips('result', ['錄取', '不錄取'], c.result, true)}</label>
      <label>預定生效日<input type="date" name="start_date" value="${esc(c.start_date || '')}"></label>
      <label class="wide">新人資料（每週追蹤）<span class="docs">${toggle('doc_basic', '基本資料', c.doc_basic)}${toggle('doc_health', '體檢資料', c.doc_health)}${toggle('doc_bank', '銀行資料', c.doc_bank)}</span></label>
      <label class="wide">後續結果${chips('outcome', ['處理中', '任職同意書已簽署', '未報到'], c.outcome || '處理中')}<small class="hint" id="signHint">三項資料都完成才能點「任職同意書已簽署」</small></label>
      <label class="wide">備註<input name="note" value="${esc(c.note || '')}" maxlength="100"></label>
      </div>
      <div class="actions">${c.id ? '<button type="button" class="btn ghost danger" id="candDel">刪除</button>' : ''}
      <button type="button" class="btn ghost" id="candCancel">取消</button><button type="submit" class="btn primary">儲存</button></div>`;
    f.onsubmit = async e => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const row = Object.assign({}, c, v, {
        role: v.emp_type === 'FT' ? 'MGR' : 'Crew',
        plan_month: C.monthStart(v.start_date || C.addMonths(v.interview_date || t, 1)),
        doc_basic: v.doc_basic === 'true', doc_health: v.doc_health === 'true', doc_bank: v.doc_bank === 'true',
        outcome_date: v.outcome && v.outcome !== '處理中' ? (c.outcome === v.outcome && c.outcome_date ? c.outcome_date : t) : null,
      });
      for (const k of ['shift', 'phone', 'interview_date', 'start_date', 'note']) if (row[k] === '') row[k] = null;
      const ph = (row.phone || '').replace(/\D/g, '');
      const dup = ph && data.candidates.find(x => !x.deleted && x.id !== row.id && x.store === row.store && (x.phone || '').replace(/\D/g, '') === ph);
      if (dup && !confirm(`這個電話已經登錄過：${dup.name || '—'}（面試 ${dup.interview_date || '—'}）\n確定還要再存一筆？`)) return;
      await save(() => D.saveCandidate(row), '已儲存');
      $('candDlg').close();
    };
    // 三項資料都完成，才出現「任職同意書已簽署」
    const sync = () => {
      const v = Object.fromEntries(new FormData(f));
      const ok = v.doc_basic === 'true' && v.doc_health === 'true' && v.doc_bank === 'true';
      const btn = f.querySelector('[data-v="任職同意書已簽署"]'), hid = f.querySelector('input[name=outcome]');
      btn.hidden = !ok; $('signHint').hidden = ok;
      if (!ok && hid.value === '任職同意書已簽署') { hid.value = '處理中'; btn.classList.remove('on'); f.querySelector('[data-v="處理中"]').classList.add('on'); }
    };
    f.addEventListener('input', sync); sync();
    $('candCancel').onclick = () => $('candDlg').close();
    if (c.id) $('candDel').onclick = async () => { if (!confirm('確定刪除這筆？')) return; await save(() => D.saveCandidate(Object.assign({}, c, { deleted: true })), '已刪除'); $('candDlg').close(); };
    $('candDlg').showModal();
  }
  async function save(fn, msg) {
    try { await fn(); await reload(); renderAll(); toast(msg); } catch (err) { toast('失敗：' + err.message); }
  }

  // ---------- 月填報 ----------
  const SHIFT4 = [['op', '開店'], ['d', '中班'], ['n', '晚班'], ['cl', '打烊']];
  const MO_ALL = ['actual_mgr', 'actual_trainer', 'low_hour', 'new_pt', 'new_ft', 'resign_pt', 'resign_ft']
    .concat(SHIFT4.map(x => 'sl_' + x[0]), SHIFT4.map(x => 'crew_' + x[0]));
  function renderMonthly() {
    const s = pick('moStore'), m = pick('moMonth') + '-01';
    renderStatus('moStatus', 'moStore', st => data.monthly.some(x => x.store === st.store && x.month === m && x.actual_crew != null));
    let r = data.monthly.find(x => x.store === s && x.month === m);
    let carried = false;
    if (!r) { // 沒填過：帶入上一次的人數（新進、離職、低工時不帶）
      const last = data.monthly.filter(x => x.store === s && x.month < m).sort((x, y) => (x.month < y.month ? 1 : -1))[0];
      r = last ? Object.assign({}, last, { new_pt: null, new_ft: null, resign_pt: null, resign_ft: null, low_hour: null, note: null }) : {};
      carried = !!last;
    }
    const inp = (k, l) => `<label>${l}<input type="number" min="0" step="1" name="${k}" value="${r[k] == null ? '' : r[k]}"></label>`;
    const row4 = (pre, title) => `<div class="mgroup"><h4>${title}</h4><div class="fgrid four">${SHIFT4.map(([k, l]) => inp(pre + k, l)).join('')}</div></div>`;
    const f = $('moForm');
    f.innerHTML = `${carried ? '<p class="hint">已帶入上次人數，有變動再改</p>' : ''}
      <div class="mgroup"><h4>人數（月底）</h4><div class="fgrid four">${inp('actual_mgr', 'FT 月薪')}${inp('actual_trainer', '訓練員')}${inp('low_hour', '低工時')}</div></div>
      ${row4('sl_', '組長')}${row4('crew_', '服務員')}
      <div class="mgroup"><h4>當月異動</h4><div class="fgrid four">${inp('new_pt', 'PT 新進')}${inp('new_ft', 'FT 新進')}${inp('resign_pt', 'PT 離職')}${inp('resign_ft', 'FT 離職')}</div></div>
      <div class="fgrid"><label class="wide">缺口說明／支援狀況<input name="note" value="${esc(r.note || '')}" maxlength="200"></label></div>
      <p class="hint" id="moSum"></p>
      <div class="actions"><button type="submit" class="btn primary">儲存</button></div>`;
    const read = () => {
      const v = Object.fromEntries(new FormData(f));
      const row = { store: s, month: m, note: v.note || null };
      for (const k of MO_ALL) row[k] = v[k] === '' ? null : Number(v[k]);
      const sl = SHIFT4.map(x => row['sl_' + x[0]]), cr = SHIFT4.map(x => row['crew_' + x[0]]);
      const tot = arr => (arr.every(x => x === null) ? null : arr.reduce((a, b) => a + (b || 0), 0));
      row.actual_sl = tot(sl);
      row.actual_crew = row.actual_sl === null && tot(cr) === null ? null : (tot(cr) || 0) + (row.actual_sl || 0);
      return row;
    };
    const show = () => { const r2 = read(); $('moSum').textContent = `組長合計 ${fmt(r2.actual_sl)}・PT 合計（服務員＋組長）${fmt(r2.actual_crew)}`; };
    f.oninput = show; show();
    f.onsubmit = e => { e.preventDefault(); save(() => D.saveMonthly(read()), '月填報已儲存'); };
  }

  // ---------- 招募計畫 ----------
  const PL = [['sales', '預估營業額'], ['ta', 'TA'], ['tplh', 'TPLH'], ['am_hours', '早班平均工時'], ['pm_hours', '晚班平均工時'], ['am_ratio', '早班營業額比例（例 0.52）'],
    ['open_daily', '每日開店需求人數'], ['close_daily', '每日打烊需求人數'], ['open_days', '開店人員每週上班天數'], ['close_days', '打烊人員每週上班天數']];
  const SH = [['open', '開店'], ['close', '打烊'], ['am', '早班（含開店）'], ['pm', '晚班（含打烊）']];
  const SHF = [['cur', '目前人數'], ['move0', '本月異動'], ['move1', '下月異動'], ['leave0', '本月離職'], ['leave1', '下月離職']];
  function renderPlan() {
    const s = pick('plStore'), m = pick('plMonth') + '-01';
    renderStatus('plStatus', 'plStore', st => data.plans.some(x => x.store === st.store && x.plan_month === m));
    $('plTarget').textContent = `${ym(m)} 計畫・${ym(C.addMonths(m, 1))} 招募・${ym(C.addMonths(m, 2))} 使用`;
    let p = data.plans.find(x => x.store === s && x.plan_month === m);
    if (!p) { // 目前人數由最近月填報的班別人數帶入：開店＝OP、打烊＝CL、早班＝OP＋中班、晚班＝晚班＋CL（組長＋服務員）
      const mm = data.monthly.filter(x => x.store === s && x.crew_op != null).sort((x, y) => (x.month < y.month ? 1 : -1))[0];
      const g = k => (mm ? (mm['sl_' + k] || 0) + (mm['crew_' + k] || 0) : null);
      p = { shifts: mm ? { open: { cur: g('op') }, close: { cur: g('cl') }, am: { cur: g('op') + g('d') }, pm: { cur: g('n') + g('cl') } } : {} };
    }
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
