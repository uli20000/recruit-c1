// 讓程式產生的畫面自動套上 Master UI 的元件名稱與狀態（不改任何資料或計算）。
// - 篩選鈕／分段鈕：原本用 .on 表示選到，這裡同步成 aria-pressed（Master UI 依它畫選到的樣子，讀屏也讀得到）
// - 分頁：.on 同步成 aria-selected
// - 表格（table.table）：每列、表頭、儲存格補上 table-row／table-heading／table-cell
// - 表單：輸入框補 input，欄位標籤補 field
(function () {
  const set = (el, attr, v) => { if (el.getAttribute(attr) !== v) el.setAttribute(attr, v); };
  const add = (el, c) => { if (!el.classList.contains(c)) el.classList.add(c); };
  function apply(root) {
    root.querySelectorAll('.chip,.segmented-item').forEach(b => set(b, 'aria-pressed', b.classList.contains('on') ? 'true' : 'false'));
    root.querySelectorAll('.tabs-item').forEach(b => set(b, 'aria-selected', b.classList.contains('on') ? 'true' : 'false'));
    root.querySelectorAll('table.table').forEach(t => {
      t.querySelectorAll('tr').forEach(r => add(r, 'table-row'));
      t.querySelectorAll('thead th').forEach(h => add(h, 'table-heading'));
      t.querySelectorAll('tbody td, tbody th').forEach(c => add(c, 'table-cell'));
    });
    root.querySelectorAll('.form input:not([type=hidden]):not([type=checkbox]):not([type=radio])').forEach(i => add(i, 'input'));
    root.querySelectorAll('.form label').forEach(l => add(l, 'field'));
  }
  let queued = false;
  const run = () => { queued = false; apply(document); };
  new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(run); } })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  apply(document);
})();
