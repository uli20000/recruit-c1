# 招募儀表板（recruit-c1）

共通規則見 KFC 資料夾的 AGENTS.md 與 招募/AGENTS.md。純 HTML／JS，GitHub Pages 直接發布 main，沒有建置步驟。

## Master UI

This project builds its interface with Master UI: classes on native elements, each described by a contract.

- Read the contract before writing a component's markup: `npx master-ui contract <name>`, and `npx master-ui list` to find one. Do not write markup from memory.
- Before building a screen, list its parts and give each one a contract. Do not rebuild a pattern the library has, even when this project already has a hand-made version of it.
- If `master-ui.json` names a `material`, design each component for it the first time it is used: give it the project's face with tokens and public properties, show it in the samples, then add it to `material.adopted`.
- Never invent a Master UI component class. Use the installed or locally owned contract, and keep project-defined classes outside the library's class families.
- Mark a state with the attribute the contract lists (`disabled`, `aria-pressed="true"`, `open`). Never add a class for a state.
- A component is a class on a native element in any framework. Do not wrap one in a component to rename it. The patterns that hold state have a component to copy: `npx master-ui add` lists them, and `ui/` may already hold one.
- To change how something looks, take the lowest step that works: a utility on the element, a theme token, a public custom property, a theme file, and only then `npx master-ui own <name>`. A project rule may select a library class to set its documented custom properties and where it stands; change what it draws through owned source.
- Icons are Master Icons unless this project names another set. Look a name up before importing it (`node node_modules/@master/icons/skills/master-icons/scripts/search.mjs "<words>"`), pick the 16, 20 or 24 drawing by the size the component gives the icon, put `icon` on it and never set `stroke-width` in CSS.
- Run `npx master-ui check` after changing markup. Fix every error and read each warning. Check the affected interactions in a browser, including the keyboard, a narrow viewport and both color schemes.

### 本專案的做法與檢查

- 樣式路線：預編譯。`vendor/master-ui-standalone.css`、`vendor/master-ui-base.css` 由 `npm run vendor` 從鎖定版本複製（@master/ui 2.3.3、@master/icons 1.0.7，package.json 用精確版本）。升級要改版本、重跑 vendor、前後截圖對照後才提交。
- 沒有 Master CSS，不能用 utility class；版面寫在 `app.css`。KFC 紅主題只改主題變數（`app.css` 最上方）。
- 圖示：`vendor/icons.js`（`window.MI`）由 vendor 腳本產生，要加圖示就在 `scripts/vendor.mjs` 的 ICONS 加名稱再重跑。
- `ui-sync.js`：把程式用的 `.on` 同步成 aria-pressed／aria-selected，並替程式產生的表格、表單補上元件名稱。
- 不用下拉選單，選項一律用按鈕（chip／segmented）。

驗證指令（在本資料夾執行）：

```bash
npm run check:ui        # master-ui check --strict index.html
node --check app.js calc.js data.js ui-sync.js
```

本機預覽用示範模式（config 留空、資料只在瀏覽器），不要連正式資料庫測試。
