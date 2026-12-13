/* eslint-disable @typescript-eslint/no-require-imports -- Actual admin component with synthetic control API only. */
const assert = require('node:assert/strict'),
  fs = require('node:fs/promises'),
  path = require('node:path'),
  http = require('node:http');
const esbuild = require('./lib/admin-fixture-esbuild.cjs'),
  { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
(async () => {
  const root = path.resolve(__dirname, '..'),
    entry = `import React from 'react';import{createRoot}from'react-dom/client';import Panel from './src/domains/system/ui/DatabaseRecoveryPanel';createRoot(document.getElementById('root')).render(<Panel/>);`;
  const built = await esbuild.build({
    stdin: { contents: entry, loader: 'tsx', resolveDir: root },
    bundle: true,
    write: false,
    platform: 'browser',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const css = await fs.readFile(
    process.env.RECOVERY_UI_CSS || '/tmp/admin-buttons-global.css',
    'utf8',
  );
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html;charset=utf-8');
    res.end(
      `<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0;padding:20px}</style></head><body><div id="root"></div><script>${built.outputFiles.find((f) => f.path.endsWith('.js')).text}</script></body></html>`,
    );
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {}),
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage(),
      origin = 'http://127.0.0.1:' + server.address().port,
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let mode = 'unconfigured',
      release;
    const requests = [],
      backupId = '20261213T010000Z-1234567890abcdef';
    const fixture = {
      primary: 'supabase',
      epoch: 5,
      blocked: false,
      pending: null,
      backup: null,
      drill: null,
      preflight: null,
      history: [],
      transfer: null,
    };
    await page.route('**/api/admin/system/database', async (route) => {
      const req = route.request();
      if (req.method() === 'GET')
        return route.fulfill({
          status: mode === 'unconfigured' ? 503 : 200,
          contentType: 'application/json',
          body: JSON.stringify(
            mode === 'unconfigured'
              ? { error: 'Chưa cấu hình dịch vụ phục hồi.' }
              : fixture,
          ),
        });
      const body = req.postDataJSON();
      requests.push(body);
      if (mode === 'hold') await new Promise((r) => (release = r));
      if (mode === 'error')
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Yêu cầu thử bị từ chối.' }),
        });
      if (body.action === 'backup')
        fixture.backup = {
          id: backupId,
          provider: fixture.primary,
          beganAt: '2026-12-13T01:00:00Z',
          snapshotCompletedAt: '2026-12-13T01:01:00Z',
        };
      if (body.action === 'preflight')
        fixture.preflight = {
          provider: 'nas',
          epoch: 5,
          ready: mode === 'ready',
          at: new Date().toISOString(),
          checks: [{ name: 'writers', ok: mode === 'ready' }],
        };
      if (body.action === 'preflight-recovery')
        fixture.preflight = {
          provider: 'supabase',
          epoch: 6,
          mode: 'recovery',
          backupId,
          ready: true,
          at: new Date().toISOString(),
          checks: [{ name: 'externalFence', ok: true }],
        };
      await route.fulfill({
        status: 202,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'fixture-job', status: 'queued' }),
      });
    });
    await page.goto(origin);
    await page.getByRole('alert').waitFor();
    assert.equal(
      await page
        .getByRole('button', { name: 'Sao lưu ngay', exact: true })
        .count(),
      0,
    );
    mode = 'error';
    await page.getByRole('button', { name: 'Tải lại', exact: true }).click();
    await page
      .getByRole('button', { name: 'Sao lưu ngay', exact: true })
      .waitFor();
    await page
      .getByRole('button', { name: 'Sao lưu ngay', exact: true })
      .click();
    await page.getByRole('alert').waitFor();
    assert.equal(fixture.primary, 'supabase');
    mode = 'hold';
    await page
      .getByRole('button', { name: 'Sao lưu ngay', exact: true })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector('button[data-admin-button="primary"]')
          ?.disabled === true,
    );
    assert.equal(
      await page
        .getByRole('button', { name: 'Sao lưu ngay', exact: true })
        .isDisabled(),
      true,
    );
    mode = 'success';
    release();
    await page.getByText(/Nguồn Supabase/).waitFor();
    await page
      .getByRole('button', { name: 'Kiểm tra điều kiện', exact: true })
      .click();
    await page.getByText('Cần hoàn tất', { exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole('button', {
          name: 'Chuyển sang PostgreSQL NAS',
          exact: true,
        })
        .count(),
      0,
    );
    mode = 'ready';
    await page
      .getByRole('button', { name: 'Kiểm tra điều kiện', exact: true })
      .click();
    const confirm = page.getByRole('textbox');
    await confirm.waitFor();
    const change = page.getByRole('button', {
      name: 'Chuyển sang PostgreSQL NAS',
      exact: true,
    });
    assert.equal(await change.isDisabled(), true);
    await confirm.fill('CHUYEN NAS 4');
    assert.equal(await change.isDisabled(), true);
    await confirm.fill('CHUYEN NAS 5');
    await change.click();
    assert.equal(requests.at(-1).confirmation, 'CHUYEN NAS 5');
    assert.equal(requests.at(-1).epoch, 5);
    fixture.primary = 'nas';
    fixture.epoch = 6;
    fixture.preflight = null;
    fixture.backup.provider = 'nas';
    fixture.verifiedBackup = { ...fixture.backup };
    fixture.backup = {
      ...fixture.backup,
      id: '20261213T020000Z-abcdef1234567890',
      beganAt: new Date().toISOString(),
    };
    fixture.drill = {
      backupId,
      verifiedAt: new Date().toISOString(),
      scope: 'fixture',
      migrations: 1,
    };
    await page.getByRole('button', { name: 'Tải lại', exact: true }).click();
    await page
      .getByText('Phục hồi khi database NAS ngừng hoạt động', { exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Kiểm tra phục hồi khẩn cấp', exact: true })
      .click();
    const recover = page.getByRole('button', {
      name: 'Phục hồi Supabase từ backup đã chọn',
      exact: true,
    });
    await recover.waitFor();
    assert.equal(await recover.isDisabled(), true);
    await page.getByRole('textbox').fill('PHUC HOI SUPABASE 6');
    assert.equal(await recover.isDisabled(), true);
    await page.getByRole('checkbox').check();
    await recover.click();
    assert.equal(requests.at(-1).acknowledgeDataLoss, true);
    assert.equal(requests.at(-1).backupId, backupId);
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        'overflow ' + width,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS actual recovery UI: unavailable state, failure/retry, pending guard, preflight gating, exact epoch confirmation, last verified recovery point survives a newer unverified backup, separate disaster/data-loss acknowledgement and 320–1440px layout. Synthetic API ports; no real database operation.',
    );
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
