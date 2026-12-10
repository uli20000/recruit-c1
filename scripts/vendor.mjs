// 把鎖定版本的 Master UI 樣式與 Master Icons 圖示複製進 vendor/（GitHub Pages 沒有建置步驟，要把檔案放進 repo）
// 升級流程：改 package.json 的版本 → npm install → npm run vendor → 對照畫面後再提交
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const nm = p => path.join(root, 'node_modules', p);
const out = path.join(root, 'vendor');
fs.mkdirSync(out, { recursive: true });
for (const f of ['standalone.css', 'base.css']) fs.copyFileSync(nm('@master/ui/dist/' + f), path.join(out, 'master-ui-' + f));
// 圖示：16px soft，依按鈕大小選 16
const ICONS = { chevronLeft: 'chevron-left', chevronRight: 'chevron-right', logOut: 'log-out', plus: 'plus', minus: 'minus' };
const svg = n => fs.readFileSync(nm(`@master/icons/icons/16/soft/${n}.svg`), 'utf8').trim()
  .replace('<svg ', '<svg class="icon" ').replace(/ width="16" height="16"/, '');
const body = Object.entries(ICONS).map(([k, n]) => `  ${k}: ${JSON.stringify(svg(n))}`).join(',\n');
const ver = n => JSON.parse(fs.readFileSync(nm(n + '/package.json'), 'utf8')).version;
fs.writeFileSync(path.join(out, 'icons.js'), `// 由 scripts/vendor.mjs 產生，勿手改。@master/icons ${ver('@master/icons')}\nwindow.MI = {\n${body}\n};\n`);
console.log('vendor: @master/ui', ver('@master/ui'), '@master/icons', ver('@master/icons'));
