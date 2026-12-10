import { test, expect, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Baseline e2e cho luồng tạo lệnh sản xuất (roadmap mục 08, M4): PO khách hàng -> duyệt SKU -> QLSX tính
 * phương án cắt -> KHSX tính lại theo xưởng + tạo lệnh + gửi Sếp -> Sếp duyệt.
 *
 * Luồng mới 08/12/2026 (anh Nhân): QLSX tính KHÔNG theo xưởng (máy mặc định MC Tự động); KHSX chọn xưởng ở thẻ phương
 * án ("Tính lại theo xưởng" - trừ đoạn tồn + cây lẻ của xưởng đó), tạo lệnh, nhập số LSX, chọn kho thành phẩm TỪNG SKU
 * rồi gửi THẲNG Sếp - bỏ bước QLSX duyệt lệnh ("Xử lý lệnh sản xuất").
 *
 * 09/12/2026: bỏ các chặng mua hàng / nhận hàng / xuất hàng của kịch bản cũ - đã lỗi thời từ trước (route
 * purchase-proposals/:id/boss-approve, nhận theo dòng đề xuất, sales-orders/.../ship không còn: nay là đơn đặt hàng NCC
 * (đợt 5b), nhận hàng theo phiếu (5d), xuất hàng theo booking (10b)) - cần bài e2e riêng cho các luồng đó. Bài này dừng
 * ở Sếp duyệt và kiểm qua API: lệnh SX đã sinh, xưởng + kho thành phẩm đúng như KHSX chọn, đề xuất mua tự sinh.
 *
 * SKU / khách hàng dùng cho PO đọc từ env (mặc định "test" / "Meiying" của DB dev): bản sao Docker dùng
 * E2E_SKU=PB-SP1 E2E_CUSTOMER="PB Khách". SKU phải có định mức ACTIVE và không bắt buộc màu dây.
 *
 * Chạy: `npm run test:e2e` (tự khởi động BE/FE/solver-stub nếu chưa chạy sẵn, xem playwright.config.ts).
 */

const API_BASE = process.env.E2E_API_BASE_URL ?? 'http://localhost:3001/api/v1';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'demo1234';
const SKU = process.env.E2E_SKU ?? 'test';
const CUSTOMER = process.env.E2E_CUSTOMER ?? 'Meiying';
const WORKSHOP = 'Xưởng Phú An';
const FG_WAREHOUSE = 'Kho thành phẩm 2';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function apiLogin(request: APIRequestContext, username: string): Promise<string> {
  const res = await request.post(`${API_BASE}/auth/login`, {
    data: { username, password: DEMO_PASSWORD },
  });
  expect(res.ok(), `login ${username}: ${res.status()} ${await res.text()}`).toBeTruthy();
  const json = await res.json();
  return json.data.accessToken as string;
}

async function apiCall(
  request: APIRequestContext,
  token: string,
  method: 'GET' | 'POST',
  path: string,
  data?: unknown,
  headers: Record<string, string> = {},
): Promise<any> {
  const res = await request.fetch(`${API_BASE}${path}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${token}`, ...headers },
  });
  const bodyText = await res.text();
  let json: any;
  try { json = JSON.parse(bodyText); } catch { json = bodyText; }
  expect(res.ok(), `${method} ${path} -> ${res.status()}: ${bodyText}`).toBeTruthy();
  return json.data ?? json;
}

async function uiLogin(page: Page, username: string) {
  page.on('dialog', (dialog) => {
    const msg = dialog.message();
    dialog.dismiss();
    throw new Error(`Unexpected alert() while logged in as ${username}: ${msg}`);
  });
  await page.goto('/login');
  await page.getByPlaceholder('Tên đăng nhập').fill(username);
  await page.getByPlaceholder('••••••••').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Đăng Nhập' }).click();
  await page.waitForURL((url) => url.pathname === '/', { timeout: 15_000 });
}

test.describe('Golden path', () => {
  test('PO -> duyệt SKU -> QLSX tính cắt -> KHSX tạo lệnh + gửi Sếp -> Sếp duyệt', async ({ browser, request }) => {
    test.setTimeout(300_000);

    const marker = `E2E ${new Date().toISOString()}`;
    const qty = 5;
    let salesOrderId = '';
    let salesOrderCode = '';
    let poCode = '';

    // ── 1. Sales tạo PO (UI thật) ──────────────────────────────────────────────
    await test.step('Sales tạo PO mới', async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await uiLogin(page, 'sales');
      await expect(page.getByText('Quản lí đơn hàng')).toBeVisible();

      await page.getByRole('button', { name: 'Tạo PO' }).click();
      await expect(page.getByText('Tạo PO mới')).toBeVisible();

      // "Mã đơn hàng" (SalesOrder.orderCode, Sales tự gõ tay từ 2026-09-10) là mã "PO" hiển thị khắp UI.
      poCode = `E2E-${Date.now()}`;
      await page.getByPlaceholder('Mã đơn hàng (vd mã PO giấy của khách) *').fill(poCode);

      const customerInput = page.getByPlaceholder('Tìm hoặc chọn khách hàng *');
      await customerInput.click();
      await customerInput.fill(CUSTOMER);
      await page.getByRole('button', { name: new RegExp(escapeRe(CUSTOMER), 'i') }).first().click();

      const skuInput = page.getByPlaceholder('Tìm hoặc chọn SKU đã duyệt *');
      await skuInput.click();
      await skuInput.fill(SKU);
      await page.getByRole('button', { name: new RegExp(`^${escapeRe(SKU)}`) }).first().click();

      // DatePicker tự vẽ lịch (không phải <input type="date">) - mở lịch rồi chọn ngày qua aria-label "dd/MM/yyyy".
      const deliveryDateObj = new Date(Date.now() + 7 * 86_400_000);
      const dd = String(deliveryDateObj.getDate()).padStart(2, '0');
      const mm = String(deliveryDateObj.getMonth() + 1).padStart(2, '0');
      const yyyy = deliveryDateObj.getFullYear();
      await page.locator('button[title="Hạn giao"]').click();
      await page.getByRole('button', { name: `${dd}/${mm}/${yyyy}` }).click();
      await page.getByPlaceholder('Tổng số').fill(String(qty));
      await page.getByPlaceholder('Ghi chú').fill(marker);

      const [resp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/sales-orders') && r.request().method() === 'POST'),
        page.getByRole('button', { name: 'Lưu' }).click(),
      ]);
      const json = await resp.json();
      salesOrderId = json.data.id;
      salesOrderCode = json.data.orderCode ?? poCode;
      expect(salesOrderId).toBeTruthy();

      await expect(page.getByText(salesOrderCode)).toBeVisible();
      await ctx.close();
    });

    // ── 2. Xác nhận SKU đã duyệt hiển thị đúng (khsx, UI thật) ─────────────────
    await test.step('KHSX xem SKU đã duyệt', async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await uiLogin(page, 'khsx');

      await page.getByRole('button', { name: 'Danh sách SKU' }).click();
      await page.getByPlaceholder('Tìm SKU, tên sản phẩm, khách hàng...').fill(SKU);
      const row = page.getByRole('row').filter({ hasText: SKU }).first();
      await expect(row).toBeVisible();
      await expect(row.getByText('Đã duyệt')).toBeVisible();
      await ctx.close();
    });

    // ── 3. QLSX tính phương án cắt - không chọn xưởng, máy mặc định MC Tự động (UI thật) ──
    let solveId = '';
    await test.step('QLSX tính phương án cắt (không theo xưởng)', async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await uiLogin(page, 'qlsx');

      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/cutting-batch-solves') && r.request().method() === 'GET'),
        page.getByRole('button', { name: 'Tối ưu cắt sắt' }).click(),
      ]);
      // Trang tự chuyển sang "Kết quả đã tính" ngay sau lần tải đầu nếu đã có lượt cũ - đợi response trên rồi mới bấm.
      await page.getByRole('button', { name: 'Chọn và tính' }).click();
      const row = page.getByRole('row').filter({ hasText: poCode });
      await expect(row).toBeVisible({ timeout: 30_000 });
      // Trang tự tick sẵn nhóm SKU "ĐỀ XUẤT" khi tải - bỏ hết rồi mới tick đúng SKU của PO này (không thì gộp nhầm SKU khác).
      const checked = page.locator('tbody input[type="checkbox"]:checked');
      while ((await checked.count()) > 0) await checked.first().uncheck();
      await row.getByRole('checkbox').check();
      await expect(page.getByRole('button', { name: 'Tính phương án cắt (1 SKU)' })).toBeVisible();

      // Đơn lẻ không lấp đầy nổi 1 cây chuẩn nên vượt ngưỡng hao hụt mặc định - chọn "Chấp nhận hao hụt cao hơn" kèm lý do.
      await page.getByRole('button', { name: /^Chế độ cắt:/ }).click();
      await page.getByText('Chấp nhận hao hụt cao hơn (đơn gấp)').click();
      await page.getByPlaceholder(/^Lý do để Sếp duyệt/).fill('E2E test - đơn lẻ không gộp, chấp nhận hao hụt cao để test luồng');

      const [solveResp] = await Promise.all([
        page.waitForResponse((r) => /\/cutting-batch-solve$/.test(r.url()) && r.request().method() === 'POST'),
        page.getByRole('button', { name: /^Tính phương án cắt/ }).click(),
      ]);
      expect(solveResp.ok(), `POST cutting-batch-solve -> ${solveResp.status()}`).toBeTruthy();
      const body = solveResp.request().postDataJSON() as { workshopId?: string; solverMachine?: string };
      // Luồng mới: QLSX tính không gửi xưởng, máy mặc định MC Tự động.
      expect(body.workshopId).toBeFalsy();
      expect(body.solverMachine).toBe('tu_dong');
      solveId = String((await solveResp.json()).data.id);
      expect(solveId).toBeTruthy();
      await ctx.close();
    });

    // ── 4. KHSX chọn xưởng -> tính lại theo xưởng -> tạo lệnh -> số LSX -> kho TP từng SKU -> gửi Sếp (UI thật) ──
    let piId = '';
    let piCode = '';
    let itemId = '';
    let lsxNumber = '';
    await test.step('KHSX tính lại theo xưởng, tạo lệnh và gửi Sếp', async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await uiLogin(page, 'khsx');

      await page.getByRole('button', { name: 'Tối ưu cắt sắt' }).click();
      // KHSX chỉ còn tab "Phương án chờ tạo lệnh"; thẻ lượt tính có data-solve-id. Solver chạy nền, trang tự tải lại.
      const card = page.locator(`[data-solve-id="${solveId}"]`);
      await expect(card).toBeVisible({ timeout: 60_000 });
      const header = card.locator('> button[aria-expanded]');
      if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click();

      // Phương án MC Tự động chưa có xưởng: chưa có nút tạo lệnh, phải chọn xưởng rồi tính lại.
      const wsSelect = card.locator(`#rework-ws-${solveId}`);
      await expect(wsSelect).toBeVisible({ timeout: 60_000 });
      await expect(card.getByRole('button', { name: /^Tạo lệnh sản xuất/ })).toHaveCount(0);
      await wsSelect.selectOption({ label: WORKSHOP });
      const [reworkResp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes(`/cutting-batch-solves/${solveId}/rework-for-workshop`) && r.request().method() === 'POST'),
        card.getByRole('button', { name: 'Tính lại theo xưởng' }).click(),
      ]);
      expect(reworkResp.ok(), `POST rework-for-workshop -> ${reworkResp.status()}`).toBeTruthy();
      const newSolveId = String((await reworkResp.json()).data.id);

      // Lượt mới tự mở; nút tạo lệnh chỉ hiện khi tính xong và đã có xưởng.
      const newCard = page.locator(`[data-solve-id="${newSolveId}"]`);
      const createBtn = newCard.getByRole('button', { name: 'Tạo lệnh sản xuất', exact: true });
      await expect(createBtn).toBeVisible({ timeout: 90_000 });
      await expect(newCard.getByText(WORKSHOP).first()).toBeVisible();

      const [claimResp] = await Promise.all([
        page.waitForResponse((r) => /\/production-invoices\/items\/\d+\/claim-solo$/.test(r.url()) && r.request().method() === 'POST'),
        createBtn.click(),
      ]);
      expect(claimResp.ok(), `POST claim-solo -> ${claimResp.status()}`).toBeTruthy();
      const claimJson = await claimResp.json();
      piId = String(claimJson.data.id);
      piCode = claimJson.data.code;
      itemId = String(claimJson.data.items?.[0]?.id ?? '');
      expect(piCode).toBeTruthy();

      // Tự chuyển sang "Lệnh sản xuất mới" - lệnh chưa có số LSX nên còn hiện mã PI.
      await expect(page.getByText('Tạo lệnh sản xuất').first()).toBeVisible();
      await page.getByPlaceholder(/^Tìm (mã PI hoặc )?số LSX/).fill(piCode);
      await page.getByText(piCode).first().click();

      // Số LSX (duy nhất) BẮT BUỘC trước khi gửi Sếp. Có tiền tố cấu hình thì ô là <select>, chưa có thì ô chữ.
      const lsxPrefix = page.getByLabel('Tiền tố số LSX').first();
      const lsxPrefixTag = await lsxPrefix.evaluate((el) => el.tagName);
      if (lsxPrefixTag === 'SELECT') await lsxPrefix.selectOption({ index: 0 });
      else await lsxPrefix.fill('EE');
      lsxNumber = String(Date.now()).slice(-6);
      await page.getByLabel('Số LSX', { exact: true }).first().fill(lsxNumber);
      await page.getByRole('button', { name: 'Lưu', exact: true }).first().click();
      // Lệnh 1 SKU hiện số LSX ở tiêu đề lệnh, lệnh gộp hiện "LSX <số>" ở từng dòng.
      await expect(page.getByText(new RegExp(`(^|LSX\\s+)[A-Z]{1,6}-${lsxNumber}$`)).first()).toBeVisible();

      // Hộp "Gửi Sếp duyệt": xưởng khoá theo phương án cắt, kho thành phẩm chọn ở từng dòng SKU.
      await page.getByRole('button', { name: 'Gửi Sếp', exact: true }).click();
      const dialogTitle = page.getByText('Gửi Sếp duyệt');
      await expect(dialogTitle).toBeVisible();
      await expect(page.getByLabel('Xưởng cơ khí gửi Sếp')).toBeDisabled();
      await page.getByLabel(new RegExp(`^Kho thành phẩm của ${escapeRe(SKU)}`)).first().selectOption({ label: `Kho TP: ${FG_WAREHOUSE}` });
      const [sendResp] = await Promise.all([
        page.waitForResponse((r) => r.url().includes(`/production-invoices/${piId}/khsx-send-to-boss-batch`) && r.request().method() === 'POST'),
        page.getByRole('button', { name: /^Gửi Sếp( \(\d+ SKU\))?$/ }).last().click(),
      ]);
      expect(sendResp.ok(), `POST khsx-send-to-boss-batch -> ${sendResp.status()}`).toBeTruthy();
      await expect(dialogTitle).toBeHidden();
      await ctx.close();
    });

    // ── 5. Sếp duyệt -> lệnh SX chính thức theo đúng phương án KHSX đã tính lại (UI thật) ──
    await test.step('Boss duyệt lệnh sản xuất', async () => {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await uiLogin(page, 'boss');

      await expect(page.getByText('Tổng hợp chờ duyệt')).toBeVisible();
      await page.getByRole('button', { name: 'Lệnh sản xuất' }).click();
      // Lệnh đã có số LSX nên danh sách hiện số LSX (không còn mã PI) - tìm theo số LSX.
      await page.getByPlaceholder(/^Tìm (mã PI hoặc )?số LSX/).fill(lsxNumber);
      const row = page.getByText(new RegExp(`^[A-Z]{1,6}-${lsxNumber}$`)).first();
      await expect(row).toBeVisible();
      await row.click();

      await page.getByRole('button', { name: 'Duyệt', exact: true }).click();
      await expect(page.getByText('Duyệt sản xuất — Tạo lệnh sản xuất')).toBeVisible();
      await page.getByRole('button', { name: 'Xác nhận duyệt' }).click();
      await expect(page.getByText('Duyệt sản xuất — Tạo lệnh sản xuất')).toBeHidden();
      await ctx.close();
    });

    // ── 6. Kiểm kết quả qua API (chỉ đọc) ─────────────────────────────────────
    await test.step('Lệnh đã duyệt đúng xưởng + kho TP, có đề xuất mua', async () => {
      const khsxToken = await apiLogin(request, 'khsx');
      const pi = await apiCall(request, khsxToken, 'GET', `/production-invoices/${piId}`);
      const item = (pi.items ?? []).find((it: any) => String(it.id) === itemId) ?? pi.items?.[0];
      expect(item?.prodApprovalStatus).toBe('APPROVED');
      expect(item?.productionOrderId).toBeTruthy();
      expect(item?.workshop?.name).toBe(WORKSHOP);
      expect(item?.warehouseName).toBe(FG_WAREHOUSE);

      // qlsx có thể thiếu PURCHASE_PROPOSAL:VIEW trên DB demo - đọc bằng khopsh (WAREHOUSE_STAFF).
      const khopshToken = await apiLogin(request, 'khopsh');
      const cps = await apiCall(request, khsxToken, 'GET', `/production-invoices/${piId}/cutting-proposals`);
      const approved = (Array.isArray(cps) ? cps : cps.data ?? []).find((c: any) => c.status === 'APPROVED');
      // Lệnh tạo từ phương án KHSX đã tính lại theo xưởng - Sếp duyệt đúng phương án đó (không chạy lại bộ giải).
      expect(approved?.solverOptions?.workshopId == null || String(approved.solverOptions.workshopId) === String(item.workshop.id)).toBeTruthy();
      expect(approved, 'phương án cắt của lệnh phải APPROVED sau khi Sếp duyệt').toBeTruthy();
      const proposals = await apiCall(request, khopshToken, 'GET', '/purchase-proposals?limit=100');
      expect(proposals.data.some((p: any) => String(p.cuttingProposalId) === String(approved.id))).toBeTruthy();
    });
  });
});
