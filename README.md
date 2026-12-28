# DNA-ERP (giao diện)

Phần mềm quản lý sản xuất của Đông Nam Á: bán hàng, kế hoạch sản xuất, mua hàng, kho, các tổ sản xuất, KCS và đóng gói.
Repo này là giao diện web (Next.js, React, TypeScript). Máy chủ và cơ sở dữ liệu nằm ở repo `DNA-ERP-BE`.

## Chạy trên máy

Cần Node.js 22 và một bản `DNA-ERP-BE` đang chạy.

```bash
npm ci
cp .env.example .env    # sửa NEXT_PUBLIC_API_BASE_URL cho đúng địa chỉ máy chủ
npm run dev             # http://localhost:3000
```

Trình duyệt gọi thẳng API ở `NEXT_PUBLIC_API_BASE_URL`, nên `CORS_ORIGIN` bên máy chủ phải có địa chỉ của giao diện.
Ý nghĩa từng biến môi trường ghi trong [.env.example](.env.example).

**Cẩn thận dữ liệu:** kiểm tra `DNA-ERP-BE` đang trỏ vào cơ sở dữ liệu nào trước khi bấm thử thao tác ghi. Thử nghiệm thì dùng cơ sở dữ liệu riêng trên máy.

## Lệnh thường dùng

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy khi phát triển |
| `npm run lint` | Kiểm quy tắc code |
| `npm test` | Chạy test (Vitest) |
| `npm run build` | Build bản chính, kiểm luôn kiểu TypeScript |
| `npm run test:e2e` | Thử trên trình duyệt (Playwright), cần máy chủ và dữ liệu thử |

GitHub Actions chạy lint, test và build mỗi khi push hoặc mở pull request vào nhánh `demo`.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/app` | Trang vào của Next.js, CSS và màu chung |
| `src/modules/pages` | Màn hình, chia theo phân hệ (Sales, ProductionPlan, Purchasing, InboundWarehouse, Manufacturing, Kcs...) |
| `src/modules/pages/Guide` | Nội dung trang Hướng dẫn sử dụng (`/guide`) |
| `src/components` | Thành phần dùng chung; `shell/AppShell.tsx` là khung menu |
| `src/services` | Hàm gọi API |
| `src/hooks`, `src/context`, `src/realtime` | Tải dữ liệu, đăng nhập, thông báo, cập nhật tức thời |
| `src/utils`, `src/constants`, `src/types` | Hàm tính, hằng số, kiểu dữ liệu |
| `e2e` | Kịch bản Playwright |
| `docs` | Changelog và tài liệu nghiệp vụ |

## Quy ước

- Nhánh làm việc chính là `demo`.
- Màu lấy từ biến trong `globals.css` và `theme-palette.css`, không viết mã màu trực tiếp, để giao diện tối hiển thị đúng.
- Hộp thoại dùng `Modal` hoặc `DialogOverlay`: đã có sẵn hỏi lại khi nhập dở, phím Esc và di chuyển bằng bàn phím.
- Thao tác khó hoàn tác thì hỏi lại bằng `useConfirm`.
- Sửa cách dùng một màn thì cập nhật bài tương ứng trong `src/modules/pages/Guide`.
