import { test, expect, type APIRequestContext, type Browser, type Page } from '@playwright/test';

/**
 * e2e mua hàng -> nhận hàng -> xuất hàng (09/12/2026), nối tiếp golden-path (bài đó dừng ở Sếp duyệt lệnh).
 *
 * Dựng lệnh đã duyệt qua API theo luồng mới gói 1 (QLSX tính -> KHSX tính lại theo xưởng -> tạo lệnh -> số LSX -> gửi Sếp ->
 * Sếp duyệt), rồi lái qua UI thật 3 chặng đã đổi từ tháng 11:
 *  - Mua hàng (đợt 5b): tick vật tư -> "Tạo đơn đặt hàng" (chọn NCC, hệ thống cấp số) -> "Sếp đã duyệt" kèm phiếu ký.
 *  - Nhận hàng theo phiếu (đợt 5d): thủ kho Phôi nhập số thực nhận + số trên phiếu giao -> "In phiếu nhập" -> chứng từ -> xác nhận.
 *  - Xuất hàng theo booking (đợt 10b): đóng gói + booking Sales dựng qua API, thủ kho thành phẩm nhập thực xuất -> "In phiếu
 *    xuất" -> ảnh phiếu ký -> "Xác nhận đã xuất".
 *
 * Ảnh / phiếu ký: fixture e2e/fixtures/phieu-da-ky.png. Môi trường không có Cloudinary thật (bản sao Docker, CI không khoá) thì
 * đặt E2E_FAKE_UPLOAD_CLOUD=<CLOUDINARY_CLOUD_NAME của BE> - bài chặn POST /uploads/* và trả đường dẫn đúng dạng hệ thống
 * (`https://res.cloudinary.com/<cloud>/image/upload/v1/dna-erp/...`, xem system-upload-url.validator.ts phía BE).
 *
 * Chạy trên bản sao Docker: E2E_API_BASE_URL=http://localhost:3011/api/v1 E2E_SKU=PB-SP1 E2E_CUSTOMER="PB Khách"
 * E2E_FAKE_UPLOAD_CLOUD=x (baseURL FE trỏ :3020 bằng cấu hình riêng). Tài khoản: sales, qlsx, khsx, boss, khopsh (thủ kho Phôi Phú
 * An), khotp (thủ kho thành phẩm), người mua đọc từ E2E_BUYER (mặc định "nhan" - phải khớp Material.buyerId của sắt trong định mức).
 */

const API_BASE = process.env.E2E_API_BASE_URL ?? 'http://localhost:3001/api/v1';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'demo1234';
const SKU = process.env.E2E_SKU ?? 'test';
const CUSTOMER = process.env.E2E_CUSTOMER ?? 'Meiying';
const BUYER = process.env.E2E_BUYER ?? 'nhan';
const FAKE_CLOUD = process.env.E2E_FAKE_UPLOAD_CLOUD ?? '';
const WORKSHOP = 'Xưởng Phú An';
const FG_WAREHOUSE_CODE = 'thanh-pham';
const FIXTURE = 'e2e/fixtures/phieu-da-ky.png';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function apiLogin(request: APIRequestContext, username: string): Promise<string> {
  const res = await request.post(`${API_BASE}/auth/login`, { data: { username, password: DEMO_PASSWORD } });
  expect(res.ok(), `login ${username}: ${res.status()} ${await res.text()}`).toBeTruthy();
  return (await res.json()).data.accessToken as string;
}

async function api(
  request: APIRequestContext,
  token: string,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  data?: unknown,
): Promise<any> {
  const res = await request.fetch(`${API_BASE}${path}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': `e2e-${Date.now()}-${Math.random()}` },
  });
  const text = await res.text();
  expect(res.ok(), `${method} ${path} -> ${res.status()}: ${text}`).toBeTruthy();
  const json = text ? JSON.parse(text) : {};
  return json.data ?? json;
}

async function waitSolved(request: APIRequestContext, token: string, id: string): Promise<any> {
  for (let i = 0; i < 90; i++) {
    const d = await api(request, token, 'GET', `/cutting-proposals/${id}`);
    if (d.status !== 'CALCULATING') return d;
    await sleep(2000);
  }
  throw new Error(`Phương án cắt ${id} chưa tính xong sau 3 phút`);
}

async function uiPage(browser: Browser, username: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('dialog', (d) => {
    const msg = d.message();
    void d.dismiss();
    throw new Error(`alert() không mong đợi (${username}): ${msg}`);
  });
  // Phiếu in mở cửa sổ mới - đóng ngay, chỉ cần hệ thống đã cấp số phiếu.
  ctx.on('page', (p) => { if (p !== page) void p.close(); });
  if (FAKE_CLOUD) {
    let n = 0;
    await page.route('**/uploads/*', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const url = `https://res.cloudinary.com/${FAKE_CLOUD}/image/upload/v1/dna-erp/e2e-${Date.now()}-${n++}.png`;
      await route.fulfill({ json: { success: true, data: { imageUrl: url, fileUrl: url } } });
    });
  }
  await page.goto('/login');
  await page.getByPlaceholder('Tên đăng nhập').fill(username);
  await page.getByPlaceholder('••••••••').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Đăng Nhập' }).click();
  await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 });
  return page;
}

test.describe('Mua hàng -> nhận hàng -> xuất hàng', () => {
  test('lệnh đã duyệt -> đơn đặt hàng NCC -> nhận hàng theo phiếu -> xuất theo booking', async ({ browser, request }) => {
    test.setTimeout(420_000);
    const qty = 2;
    const poCode = `E2E-MNX-${Date.now()}`;
    const lsxNumber = String(Date.now()).slice(-6);

    // ── 1. Sales tạo PO (UI thật, cùng cách golden-path) ─────────────────────
    let salesOrderId = '';
    await test.step('Sales tạo PO', async () => {
      const page = await uiPage(browser, 'sales');
      await page.getByRole('button', { name: 'Tạo PO' }).click();
      await page.getByPlaceholder('Mã đơn hàng (vd mã PO giấy của khách) *').fill(poCode);
      const customerInput = page.getByPlaceholder('Tìm hoặc chọn khách hàng *');
      await customerInput.click();
      await customerInput.fill(CUSTOMER);
      await page.getByRole('button', { name: new RegExp(escapeRe(CUSTOMER), 'i') }).first().click();
      const skuInput = page.getByPlaceholder('Tìm hoặc chọn SKU đã duyệt *');
      await skuInput.click();
      await skuInput.fill(SKU);
      await page.getByRole('button', { name: new RegExp(`^${escapeRe(SKU)}`) }).first().click();
      const d = new Date(Date.now() + 10 * 86_400_000);
      const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
      await page.locator('button[title="Hạn giao"]').click();
      await page.getByRole('button', { name: label }).click();
      await page.getByPlaceholder('Tổng số').fill(String(qty));
      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/sales-orders') && r.request().method() === 'POST'),
        page.getByRole('button', { name: 'Lưu' }).click(),
      ]);
      salesOrderId = String((await resp.json()).data.id);
      await page.context().close();
    });

    // ── 2. Dựng lệnh đã duyệt qua API theo luồng mới gói 1 ────────────────────
    const t = {
      sales: await apiLogin(request, 'sales'),
      qlsx: await apiLogin(request, 'qlsx'),
      khsx: await apiLogin(request, 'khsx'),
      boss: await apiLogin(request, 'boss'),
      khotp: await apiLogin(request, 'khotp'),
    };
    let itemId = '';
    let piId = '';
    let cuttingProposalId = '';
    let lsxCode = '';
    await test.step('Dựng lệnh đã duyệt (API)', async () => {
      const cands = await api(request, t.khsx, 'GET', '/cutting-batch-candidates');
      itemId = cands.items.find((c: any) => c.salesOrderCode === poCode)?.productionInvoiceItemId;
      expect(itemId, 'SKU của PO vừa tạo phải có trong danh sách chờ tính').toBeTruthy();

      const solve = await api(request, t.qlsx, 'POST', '/cutting-batch-solve', {
        productionInvoiceItemIds: [itemId],
        solverMachine: 'tu_dong',
        solverMaxWastePctOverride: 100,
        solverOverrideReason: 'E2E mua-nhận-xuất: đơn lẻ',
      });
      await waitSolved(request, t.qlsx, String(solve.id));
      const workshops = await api(request, t.khsx, 'GET', '/workshops');
      const ws = (Array.isArray(workshops) ? workshops : workshops.data).find((w: any) => w.name === WORKSHOP);
      const rework = await api(request, t.khsx, 'POST', `/cutting-batch-solves/${solve.id}/rework-for-workshop`, { workshopId: String(ws.id) });
      const reworked = await waitSolved(request, t.khsx, String(rework.id));
      expect(reworked.status).toBe('DRAFT');
      cuttingProposalId = String(rework.id);

      const pi = await api(request, t.khsx, 'POST', `/production-invoices/items/${itemId}/claim-solo`, { cuttingProposalId });
      piId = String(pi.id);
      const params = await api(request, t.khsx, 'GET', '/system-config/planning-params');
      const prefix: string = (params.lsxPrefixes ?? [])[0] ?? 'EE';
      lsxCode = `${prefix}-${lsxNumber}`;
      await api(request, t.khsx, 'PATCH', `/production-invoices/${piId}/items/${itemId}/lsx`, { lsxCode });
      await api(request, t.khsx, 'POST', `/production-invoices/${piId}/khsx-send-to-boss-batch`, {
        warehouseCode: FG_WAREHOUSE_CODE,
        warehouseName: 'Kho thành phẩm',
      });
      await api(request, t.boss, 'POST', `/production-invoices/${piId}/items/${itemId}/approve`);
    });

    // ── 3. Mua hàng: tạo đơn đặt hàng NCC + "Sếp đã duyệt" (UI thật) ───────────
    await test.step(`Mua hàng (${BUYER}) tạo đơn đặt hàng NCC và xác nhận Sếp đã duyệt`, async () => {
      const page = await uiPage(browser, BUYER);
      await expect(page.getByRole('heading', { name: 'Lệnh mua vật tư' })).toBeVisible();
      await page.getByText(poCode).first().click();

      const loose = page.locator('input[type="checkbox"][aria-label^="Chọn "]');
      await expect(loose.first()).toBeVisible();
      const n = await loose.count();
      for (let i = 0; i < n; i++) await loose.nth(i).check();
      await page.getByRole('button', { name: 'Tạo đơn đặt hàng' }).click();
      const supplier = page.locator('#so-supplier');
      await expect(supplier.locator('option').nth(1)).toBeAttached();
      await supplier.selectOption({ index: 1 });
      const [orderResp] = await Promise.all([
        page.waitForResponse((r) => /\/supplier-orders$/.test(r.url()) && r.request().method() === 'POST'),
        page.getByRole('button', { name: 'Tạo đơn, cấp số' }).click(),
      ]);
      expect(orderResp.ok(), `POST supplier-orders -> ${orderResp.status()}`).toBeTruthy();

      await page.getByRole('button', { name: 'Sếp đã duyệt' }).first().click();
      await page.locator('input[type="file"]').last().setInputFiles(FIXTURE);
      const [approveResp] = await Promise.all([
        page.waitForResponse((r) => /\/supplier-orders\/\d+\/boss-approve$/.test(r.url()) && r.request().method() === 'POST'),
        page.getByRole('button', { name: 'Xác nhận', exact: true }).click(),
      ]);
      expect(approveResp.ok(), `POST boss-approve -> ${approveResp.status()}`).toBeTruthy();
      await page.context().close();
    });

    // ── 4. Kho Phôi nhận hàng theo phiếu (UI thật) ────────────────────────────
    // Nhận MỌI dòng của lệnh đang chờ ở kho Phôi (sắt cây, thanh nhôm, tán rút…): sắt đủ tồn thì không phải mua, lệnh chỉ còn vật tư
    // khác - bài vẫn đi đủ đường nhận theo phiếu. Mỗi lần nhận xong dòng đó rời danh sách chờ.
    await test.step('Kho Phôi nhận hàng theo phiếu — UI thật', async () => {
      const page = await uiPage(browser, 'khopsh');
      await page.goto('/?m=inbound_warehouse&p=nhap-kho');
      const rows = page.getByRole('row').filter({ hasText: lsxCode });
      await expect(rows.first(), 'lệnh phải có hàng chờ nhập ở kho Phôi').toBeVisible({ timeout: 20_000 });
      let received = 0;
      for (let i = 0; i < 12 && (await rows.count()) > 0; i++) {
        await rows.first().click();
        // Tiêu đề chi tiết: "Đơn <NCC> – Số x/yyyy · Kho … · Còn chờ nhận <n> <đơn vị>" - nhận đúng phần còn chờ.
        const header = page.getByText(/Còn chờ nhận/).first();
        await expect(header).toBeVisible();
        const remain = /Còn chờ nhận\s+([\d.,]+)/.exec(await header.innerText())?.[1]?.replace(',', '.') ?? '';
        expect(remain, 'đọc được số còn chờ nhận').toMatch(/^\d/);
        await page.getByPlaceholder('Số lượng').fill(remain);
        // Ô thứ 3 = "SL trên phiếu giao" (sau "Số lượng" × "1").
        await page.locator('input[type="number"]').nth(2).fill(remain);
        await page.getByRole('button', { name: /^In (lại )?phiếu nhập$/ }).click();
        await expect(page.getByRole('button', { name: 'In lại phiếu nhập' })).toBeVisible();
        const files = page.locator('input[type="file"]');
        const slots = await files.count();
        for (let s = 0; s < slots; s++) await files.nth(s).setInputFiles(FIXTURE);
        const [recv] = await Promise.all([
          page.waitForResponse((r) => /\/purchase-receipts$/.test(r.url()) && r.request().method() === 'POST'),
          page.getByRole('button', { name: 'Xác nhận nhập kho' }).click(),
        ]);
        expect(recv.ok(), `POST purchase-receipts -> ${recv.status()}: ${await recv.text()}`).toBeTruthy();
        received++;
        await page.goto('/?m=inbound_warehouse&p=nhap-kho');
        await expect(page.getByRole('columnheader', { name: 'Vật tư' })).toBeVisible();
      }
      expect(received).toBeGreaterThan(0);
      await expect(rows).toHaveCount(0);
      await page.context().close();
    });


    // ── 5. Đóng gói + booking Sales (API) rồi kho thành phẩm xuất theo booking (UI thật) ──
    const bookingNo = `E2E-BK-${lsxNumber}`;
    let bookingId = '';
    await test.step('Đóng gói đủ + Sales tạo và xác nhận booking (API)', async () => {
      const pi = await api(request, t.khsx, 'GET', `/production-invoices/${piId}`);
      const item = pi.items.find((x: any) => String(x.id) === itemId);
      await api(request, t.qlsx, 'POST', `/production-orders/${item.productionOrderId}/floor-start`);
      await api(request, t.khotp, 'POST', `/production-invoices/${piId}/items/${itemId}/packaging`, { boxesPacked: qty });
      const so = await api(request, t.sales, 'GET', `/sales-orders/${salesOrderId}`);
      const b = await api(request, t.sales, 'POST', '/bookings', {
        bookingNo,
        customerId: String(so.customerId ?? so.customer?.id),
        pod: 'E2E POD',
        warehouseCode: FG_WAREHOUSE_CODE,
        lines: [{ productionInvoiceItemId: itemId, qty }],
      });
      bookingId = String(b.id);
      await api(request, t.sales, 'POST', `/bookings/${bookingId}/confirm`);
    });

    await test.step('Kho thành phẩm xuất theo booking — UI thật', async () => {
      const page = await uiPage(browser, 'khotp');
      await page.goto('/?m=inbound_warehouse&p=xuat-kho');
      const tabBtn = page.getByRole('button', { name: 'Xuất theo đơn hàng' });
      if (await tabBtn.count()) await tabBtn.first().click();
      // Thẻ booking mang data-focus-id="BOOKING:<id>" (focusAttr - dùng cho nháy dòng khi mở từ thông báo).
      const card = page.locator(`[data-focus-id="BOOKING:${bookingId}"]`);
      await expect(card).toBeVisible({ timeout: 20_000 });
      const qtyInput = card.getByLabel(new RegExp(`^Thực xuất ${escapeRe(SKU)}`));
      if (await qtyInput.count()) await qtyInput.fill(String(qty));
      await card.getByRole('button', { name: /^In (lại )?phiếu xuất$/ }).click();
      await expect(card.getByRole('button', { name: 'In lại phiếu xuất' })).toBeVisible();
      await card.locator('input[type="file"]').setInputFiles(FIXTURE);
      const [ship] = await Promise.all([
        page.waitForResponse((r) => /\/booking-shipments\/\d+\/ship$/.test(r.url()) && r.request().method() === 'POST'),
        card.getByRole('button', { name: 'Xác nhận đã xuất' }).click(),
      ]);
      expect(ship.ok(), `POST ship -> ${ship.status()}: ${await ship.text()}`).toBeTruthy();
      await page.context().close();

      const booking = await api(request, t.sales, 'GET', `/bookings/${bookingId}`);
      expect(booking.status).toBe('SHIPPED');
      const so = await api(request, t.sales, 'GET', `/sales-orders/${salesOrderId}`);
      expect(Number(so.items?.[0]?.shippedQty)).toBe(qty);
    });
  });
});
