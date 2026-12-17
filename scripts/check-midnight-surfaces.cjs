/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS browser fixture. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const moduleCss = p => read(p).replace(/:global\(([^)]+)\)/g, '$1');
const foundation = { exports: {} };
vm.runInNewContext(ts.transpileModule(read('src/domains/shared/ui/admin-design-contract/admin-ui.foundation.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, foundation);
const palettes = { simple: foundation.exports.ADMIN_UI_FOUNDATION.colors, dark: foundation.exports.ADMIN_DARK_COLORS };
function fixture() {
  const sharedIcon = { exports: {} };
  vm.runInNewContext(ts.transpileModule(read('src/domains/shared/ui/admin-design-contract/AdminOverdueIcon.tsx'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, { exports: sharedIcon.exports, require: id => id.endsWith('.css') ? { default: { icon: 'overdueIcon' } } : require(id) });
  const overdue = require('react-dom/server').renderToStaticMarkup(require('react').createElement(sharedIcon.exports.AdminOverdueIcon));
  const toolbar = read("src/domains/shared/ui/admin-design-contract/admin-ui.tokens.ts").match(/toolbar:\s*"([^"]+)"/)[1];
  const events = ['Setup quán cà phê CàLab', 'BCPA bảo trì eOffice', 'Xử lý media · Seiko', 'Kiểm tra chi phí sửa'];
  const days = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(2026, 10, 30 + i);
    const outside = date.getMonth() !== 11;
    const today = !outside && date.getDate() === 16;
    return `<div class="day" role="button" tabindex="0" data-outside="${outside}" data-today="${today}" aria-label="Ngày ${date.getDate()}"><div class="day-number"><span class="date">${date.getDate()}</span></div>${!outside && i % 5 !== 4 ? events.slice(0, i % 3 + 1).map((title, n) => `<button type="button" class="event" data-done="${i % 9 === 0}" title="${title}" style="--calendar-event-color:${n ? '#8b5cf6' : '#e879b9'};background:#fce7f3;color:#0f172a;${n === 0 && i < 16 ? 'border-left:2px solid #d5a661;' : ''}">${n === 0 ? '<small>09:00</small> ' : ''}${title}</button>`).join('') : ''}</div>`;
  }).join('');
  return `<!doctype html><html lang="vi" data-admin-appearance="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Midnight Blue — Rà giao diện</title><style>
${read('src/domains/shared/ui/admin-design-contract/AdminAppearance.css')}
${moduleCss('src/domains/personal-work/ui/PersonalWorkCalendar.module.css')}
${moduleCss('src/domains/shared/ui/admin-design-contract/AdminOverdueIcon.module.css').replace(/\.icon\b/g, '.overdueIcon')}
${moduleCss('src/domains/personal-work/ui/PersonalWorkShareEditor.module.css')}
${read('src/domains/storefront/content/manager.css')}
*{box-sizing:border-box}body{margin:0;font:13px/1.5 Arial,sans-serif}button,select,input{font:inherit}button{cursor:pointer}header{display:flex;gap:12px;justify-content:space-between;flex-wrap:wrap;padding:16px 24px;border-bottom:1px solid var(--admin-color-divider);align-items:center}header small{color:var(--admin-color-muted)}nav{display:flex;gap:6px;flex-wrap:wrap}nav button,.tools button{border:1px solid var(--admin-color-controlBorder);border-radius:6px;background:var(--admin-color-canvas);color:var(--admin-color-body);padding:6px 10px}button[aria-pressed=true]{background:var(--admin-color-focusSurface);color:var(--admin-color-focusLabel)}main{max-width:1280px;margin:auto;padding:24px}.tools{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}.tools h2{font-size:16px;margin:0}.legend{font-size:11px;color:var(--admin-color-muted);margin:0 0 12px}.weekdays>div{padding:10px;text-align:center;font-size:11px}.month-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.day-number{display:flex;justify-content:flex-start;margin-bottom:7px}.event{display:block;width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left;border:0;border-radius:4px;font-size:11px;line-height:18px;padding:2px 5px;margin-top:4px}.event[data-done=true]{text-decoration:line-through}small{font-size:10px}.panel{padding:20px;border-radius:10px;max-width:640px}.panel p{color:var(--admin-color-muted)}.panel h2{font-size:15px;margin:0}.panel select{padding:8px;border:1px solid var(--admin-color-controlBorder);border-radius:6px;max-width:100%}.sfc{padding:0}.editor-fixture{display:grid;grid-template-columns:220px minmax(0,1fr);gap:24px}.editor-fixture .sfc-section-nav{padding-right:16px}.sfc-section-select strong{font-weight:500}.sfc-product{border-bottom:0}.sfc-product strong{font-weight:500}.fixture-media{background:#fff;width:64px;height:48px;object-fit:contain}#feedback{color:var(--admin-color-muted);font-size:12px;min-height:20px;margin:12px 0}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}[hidden]{display:none!important}@media(max-width:640px){main{padding:16px}.editor-fixture{grid-template-columns:1fr}.event{font-size:10px;padding:2px}.event small{display:none}.weekdays>div{padding:8px 2px}.day-number{margin-bottom:4px}.frame{border-radius:8px}header{padding:12px 16px}}
</style><header><div><strong>Midnight Blue</strong> <small>Preview bố cục · Dữ liệu mẫu</small></div><nav aria-label="Giao diện"><button type="button" data-theme="dark" aria-pressed="true">Midnight Blue</button><button type="button" data-theme="simple" aria-pressed="false">Simple</button></nav></header><main><nav style="margin-bottom:22px" aria-label="Màn hình xem thử"><button data-view="calendar" aria-pressed="true">Lịch công việc</button><button data-view="sharing" aria-pressed="false">Chia sẻ công việc</button><button data-view="website" aria-pressed="false">Quản lý website</button></nav>
<section id="calendar"><div class="tools"><h2>Lịch công việc</h2><div><strong>Tháng 12 năm 2026</strong> <button type="button" id="today">Hôm nay</button></div></div><p class="legend">Màu nhẹ theo nhóm · ${overdue} Quá hạn · Gạch ngang: đã xong</p><div class="frame"><div class="weekdays">${['T2','T3','T4','T5','T6','T7','CN'].map(d=>`<div>${d}</div>`).join('')}</div><div class="month-grid">${days}</div></div><p id="feedback" role="status"></p></section>
<section id="sharing" hidden><div class="panel"><div class="heading"><div><h2>Chia sẻ công việc</h2><p>Người nhận chỉ thấy công việc được chia sẻ. Lịch Google của họ không tự động thay đổi.</p></div><select aria-label="Thêm người được chia sẻ"><option>+ Thêm người</option><option>Long</option></select></div><p>Công việc này chưa được chia sẻ.</p></div><div id="checklist-editor" class="${toolbar}" style="background:rgba(248,250,252,.6);border:1px solid #e2e8f0;margin-top:20px;padding:14px;border-radius:10px;max-width:640px"><label style="display:block;color:var(--admin-color-body);font-size:12px">Tên đầu việc<input value="Lắp 3 Camera" style="display:block;width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:6px;margin-top:6px"></label><p style="font-size:12px;color:var(--admin-color-muted)">▸ Lịch · Ngày bắt đầu và hạn chót</p><label style="display:block;font-size:12px">Nội dung cập nhật<textarea style="display:block;width:100%;padding:10px;border:1px solid #e2e8f0;border-radius:6px;margin-top:6px" placeholder="Kết quả, vấn đề hoặc bước tiếp theo của đầu việc này…"></textarea></label><div style="display:flex;justify-content:flex-end;gap:12px;margin-top:12px"><button type="button" style="color:var(--admin-color-muted);background:transparent;border:0;padding:8px">Bỏ qua</button><button type="button" style="color:#fff;background:#2563eb;border:0;border-radius:6px;padding:8px 12px">Lưu đầu việc</button></div></div></section>
<section id="website" class="sfc sfc-home" hidden><div class="editor-fixture"><aside class="sfc-section-nav"><h2>Các khối trang chủ</h2>${['Ảnh mở đầu','Đồng hồ nổi bật','Về Vintic','Bộ sưu tập'].map((n,i)=>`<div class="sfc-section-row ${i===0?'is-selected':''}"><button type="button" class="sfc-section-select"><strong>${n}</strong><small>Đang bật</small></button></div>`).join('')}</aside><div><h2>Đồng hồ nổi bật</h2><label class="sfc-field"><span>Tiêu đề khối</span><input value="Đồng hồ nổi bật"></label><p class="sfc-help">Chỉ hiển thị đồng hồ đủ điều kiện public. Tên, giá và tình trạng luôn lấy từ kho.</p>${['1970s IWC 3276 Jumbo TV Case Automatic','Universal White Shadow 866105 Ultra Slim Automatic','1990s Omega Constellation 1552.40.0 Quartz'].map((n,i)=>`<div class="sfc-product"><span><strong>${i+1}. ${n}</strong></span><button type="button">↑</button></div>`).join('')}<div class="sfc-readiness" style="padding:12px;margin-top:20px">Chưa chọn ảnh cho bộ sưu tập.</div><p class="sfc-help">Ảnh giữ màu gốc:</p><img class="fixture-media" alt="Ảnh kiểm tra màu" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='48'%3E%3Crect width='64' height='48' fill='white'/%3E%3Ccircle cx='32' cy='24' r='15' fill='%23c7bca6'/%3E%3C/svg%3E"></div></div></section></main><script>const palettes=${JSON.stringify(palettes)};function theme(value){document.documentElement.dataset.adminAppearance=value;for(const [k,v]of Object.entries(palettes[value]))document.documentElement.style.setProperty('--admin-color-'+k,v);document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===value)))}theme('dark');document.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>theme(b.dataset.theme));document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==b.dataset.view);document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});document.querySelectorAll('.day').forEach(d=>{d.onclick=()=>document.getElementById('feedback').textContent=d.getAttribute('aria-label')+' · Bản xem thử, không tạo dữ liệu.';d.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();d.click()}}});document.getElementById('today').onclick=()=>document.querySelector('[data-today=true]').focus();</script></html>`;
}
module.exports = { fixture };
if (require.main === module) (async () => {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
  const browser = await chromium.launch({ headless: true, ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}) });
  try {
    for (const width of [320, 390, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      await page.setContent(fixture());
      assert.equal(await page.locator('.overdueIcon').evaluate(el => getComputedStyle(el).color), 'rgb(251, 191, 36)');
      const dark = await page.locator('.day[data-outside="true"]').first().evaluate(el => getComputedStyle(el).backgroundColor);
      assert.equal(dark, 'rgb(17, 26, 37)');
      assert.equal(await page.locator('.weekdays').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(23, 34, 48)');
      await page.getByRole('button', { name: 'Hôm nay', exact: true }).click();
      assert.equal(await page.locator('.day[data-today="true"]').evaluate(el => document.activeElement === el), true);
      await page.getByRole('button', { name: 'Chia sẻ công việc', exact: true }).click();
      assert.equal(await page.locator('.panel').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(28, 39, 53)');
      assert.equal(await page.locator('#checklist-editor').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(28, 39, 53)');
      assert.equal(await page.locator('#checklist-editor input').evaluate(el => getComputedStyle(el).color), 'rgb(241, 245, 249)');
      await page.getByRole('button', { name: 'Quản lý website', exact: true }).click();
      await page.locator('.sfc-section-row').nth(1).hover();
      assert.equal(await page.locator('.sfc-section-row').nth(1).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(34, 53, 75)');
      assert.equal(await page.locator('.sfc-product').first().evaluate(el => getComputedStyle(el).borderTopColor), 'rgba(0, 0, 0, 0)');
      assert.equal(await page.locator('.fixture-media').evaluate(el => getComputedStyle(el).filter), 'none');
      for (const theme of ['simple', 'dark']) {
        await page.locator(`[data-theme="${theme}"]`).click();
        assert.equal(await page.locator('.overdueIcon').evaluate(el => getComputedStyle(el).color), theme === 'dark' ? 'rgb(251, 191, 36)' : 'rgb(223, 197, 142)');
        for (const view of ['calendar','sharing','website']) {
          await page.locator(`[data-view="${view}"]`).click();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${theme}/${view}/${width}: horizontal overflow`);
        }
      }
      await page.close();
      console.log(`Midnight/Simple palette, focus and layout verified at ${width}px`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
