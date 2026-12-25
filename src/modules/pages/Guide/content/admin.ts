import type { GuideGroup } from '../types';
import type { GuideArticle } from '../types';
import { materialsCatalogArticles, materialsRoleArticle } from './materialsShared';

// Ảnh của các bài Vật tư dùng chung - chụp trong phân hệ Admin (có sidebar quản trị). Bên Quản lý
// vật tư gắn bộ ảnh riêng, xem materials.ts.
const MATERIAL_SCREENSHOTS: Record<string, string> = {
  'admin-quan-ly-vat-tu-role': '/guide-screens/admin-quan-ly-vat-tu-role.png',
  'vt-bang-vat-tu': '/guide-screens/admin-vat-tu.png',
  'vt-them-vat-tu': '/guide-screens/admin-vat-tu-them.png',
  'vt-nhom-phan-loai': '/guide-screens/admin-vat-tu-nhom-con-sat.png',
  'vt-hao-hut-hang-loat': '/guide-screens/admin-vat-tu-hao-hut-hang-loat.png',
  'vt-sua-xoa': '/guide-screens/admin-vat-tu-sua.png',
};
const withMaterialShot = (a: GuideArticle): GuideArticle =>
  MATERIAL_SCREENSHOTS[a.id] ? { ...a, screenshot: MATERIAL_SCREENSHOTS[a.id] } : a;

// Nguồn: AdminApp.tsx, UsersPage.tsx, MfgWarehousesPage.tsx (chế độ isAdmin=true),
// OfficeSuppliesAdminPage.tsx, PhoiSkuAdminPage.tsx, AuditLogPage.tsx, MasterDataPage.tsx
// (SuppliersPage/SalesCustomersPage/ExportCustomersPage/MaterialGroupsPage/MaterialsPage/
// WeavingPointsPage/DefectReasonsPage), BusinessDataPage.tsx, AttachmentsPage.tsx,
// NotificationsPage.tsx, SystemConfigPage.tsx, SystemStatusPage.tsx — đọc mã nguồn 22/09/2026,
// đối chiếu lại 12/10/2026.

export const adminGroup: GuideGroup = {
  id: 'admin',
  title: 'Quản trị hệ thống',
  icon: 'Shield',
  color: 'var(--fg-334155)',
  bg: 'var(--bg-e2e8f0)',
  roles: ['admin', 'materials'],
  description: 'Tạo tài khoản và kho, khai báo danh mục nền (vật tư, khách hàng, NCC...), xử lý sự cố kỹ thuật.',
  articles: [
    {
      id: 'admin-nguoi-dung',
      title: 'Tạo và quản lý tài khoản (Người dùng & Phân quyền)',
      roles: ['admin'],
      purpose: 'Nơi DUY NHẤT tạo tài khoản cho mọi vai trò trong hệ thống, gán "Loại nhân viên" quyết định họ dùng module nào.',
      screenshot: '/guide-screens/admin-nguoi-dung.png',
      mock: {
        title: 'Thêm tài khoản',
        formFields: ['Họ tên *', 'Tên đăng nhập *', 'Email *', 'Mật khẩu *', 'Vai trò *', 'Loại nhân viên'],
        buttons: ['Hủy', 'Lưu'],
      },
      tables: [
        {
          title: 'Từng ô trên form "Thêm tài khoản"',
          columns: ['Ô', 'Bắt buộc', 'Quy tắc'],
          rows: [
            ['Họ tên', 'Có', 'Tên hiển thị của người dùng.'],
            ['Tên đăng nhập', 'Có', 'Tối thiểu 3 ký tự, chỉ chữ, số và các dấu . _ -. Chỉ nhập được lúc tạo — khi sửa tài khoản ô này chỉ hiển thị.'],
            ['Email', 'Có', 'Chỉ nhập được lúc tạo — khi sửa tài khoản ô này chỉ hiển thị.'],
            ['Mật khẩu', 'Có', 'Tối thiểu 8 ký tự. Sau này đổi bằng nút "Đặt lại mật khẩu", không sửa trong form sửa thông tin.'],
            ['Vai trò', 'Có', 'Quản trị viên / Giám đốc / Nhân viên.'],
            ['Loại nhân viên', 'Có, khi Vai trò là Nhân viên', 'Văn phòng / Kho / Định mức / Sản xuất — xem bảng dưới.'],
          ],
        },
        {
          title: 'Loại nhân viên và ô phải chọn kèm',
          intro: 'Loại nhân viên quyết định người đó dùng phân hệ nào sau khi đăng nhập.',
          columns: ['Loại nhân viên', 'Ô chọn kèm', 'Các lựa chọn'],
          rows: [
            ['Văn phòng', 'Chức năng', 'Sales / KH Sản xuất (KHSX) / Quản lý sản xuất (QLSX) / Mua hàng / Quản lý vật tư.'],
            ['Kho', 'Kho phụ trách + Giữ thêm kho', 'Kho phụ trách = kho chính, không bắt buộc chọn ngay. Người giữ 2 kho (ví dụ chị giữ cả kho Phôi và kho Hàn Phú An) tick thêm kho ở "Giữ thêm kho" — người đó tự đổi ở ô "Kho đang làm" trên màn kho, không phải đăng xuất.'],
            ['Định mức', 'Vị trí', 'NV Định mức mảnh / NV Định mức chi tiết.'],
            ['Sản xuất', 'Công đoạn và Kho phụ trách (KCS: thêm Xưởng phụ trách)', 'Công đoạn: Phôi/Hàn/Sơn hoặc KCS. Kho phụ trách mặc định là Kho Phôi Phú An. KCS gắn xưởng thì chỉ thấy và chấm đợt của xưởng đó (KCS Sơn thấy cả lệnh xưởng khác nhờ sơn ở xưởng mình); để "Tất cả xưởng" thì thấy mọi xưởng như trước.'],
          ],
        },
        {
          title: 'Các nút trên mỗi dòng tài khoản',
          columns: ['Nút', 'Dùng để', 'Lưu ý'],
          rows: [
            ['Khóa / Mở khóa', 'Chặn hoặc cho phép tài khoản đăng nhập.', 'Không tự khoá được chính mình.'],
            ['Đặt lại mật khẩu', 'Đặt mật khẩu mới cho người dùng.', 'Nhập mật khẩu mới 2 lần.'],
            ['Chuyển giao vật tư mua hàng', 'Chuyển toàn bộ vật tư một nhân viên Mua hàng đang phụ trách sang người khác: chọn người nhận ở "Chuyển cho", bấm "Chuyển N vật tư".', 'Chỉ có với nhân viên Mua hàng. Làm TRƯỚC khi khoá tài khoản cũ.'],
          ],
        },
      ],
      stepsTitle: 'Tạo tài khoản mới',
      steps: [
        'Bấm "Thêm tài khoản".',
        'Nhập Họ tên, Tên đăng nhập, Email, Mật khẩu và chọn Vai trò theo bảng trên.',
        { text: 'Nếu Vai trò là Nhân viên: chọn "Loại nhân viên", rồi chọn ô kèm theo của loại đó.', critical: true },
        'Bấm "Lưu".',
        'Tài khoản thống kê (người nhập sản lượng thay công nhân): ở cột "Chức năng" của dòng tài khoản bấm "Nhập thay", tick "Tổ được nhập thay" (Phôi / Hàn / Sơn...). Tài khoản có ít nhất 1 tổ sẽ thấy mục "Nhập sản lượng"; bỏ hết tổ thì không còn nhập thay. Mọi xưởng đều dùng cách này, không còn nút bật / tắt theo xưởng.',
        'Tài khoản công nhân xưởng: dòng công nhân có nút "Xưởng" ở cột "Chức năng" (tài khoản thường mới có nút "Nhập thay"). Bấm "Xưởng" để gắn xưởng cho công nhân; công nhân chưa gắn xưởng thì người thống kê không chọn được. Đổi xưởng sẽ đăng xuất công nhân trên mọi máy. Công nhân đăng nhập bằng tên đăng nhập và mật khẩu, không quét mã, không tự báo, chỉ xem "Sản lượng của tôi".',
        'Chuyền kiểm / Đóng gói: không ghi tên công nhân, không cần tạo tài khoản công nhân cho hai tổ này. Thủ kho thành phẩm nhập số cho cả tổ.',
      ],
      result: 'Tài khoản mới có thể đăng nhập và tự động vào đúng module tương ứng với loại nhân viên đã chọn.',
      warnings: [
        'Mỗi tài khoản Kho chỉ phụ trách được đúng 1 kho tại 1 thời điểm — muốn đổi thủ kho của một kho, phải gỡ người cũ (đặt về trống) trước rồi mới gán được người mới.',
        'Không thể tự khoá/xoá/đổi vai trò của chính tài khoản đang đăng nhập.',
        'Hệ thống CHẶN khoá, xoá hoặc bỏ chức năng Mua hàng của một tài khoản khi người đó còn đang phụ trách vật tư — phải chuyển giao hết vật tư trước. Đừng đổi tên tài khoản cũ để giao cho người mới: lịch sử duyệt mua lưu theo tài khoản, đổi tên sẽ ghi việc người cũ đã làm sang tên người mới.',
        'Việc phân công vật tư cho từng nhân viên Mua hàng làm ở Admin > Vật tư (cột "Nhân viên mua hàng"), không còn gán theo kho.',
      ],
      commonErrors: [
        { issue: '"Email ... đã được dùng" / "Tên đăng nhập ... đã được dùng"', cause: 'Email hoặc tên đăng nhập đã tồn tại.', fix: 'Đổi sang giá trị khác chưa dùng.' },
        { issue: '"Bạn không thể tự đổi vai trò của mình" / "...tự vô hiệu hoá tài khoản của mình" / "...tự xoá tài khoản của mình"', cause: 'Đang cố tự khoá/xoá/đổi vai trò chính mình.', fix: 'Nhờ một Admin khác thực hiện thay nếu thật sự cần.' },
        { issue: '"Bắt buộc" hiện dưới một trường', cause: 'Trường bắt buộc bị bỏ trống.', fix: 'Điền đầy đủ các trường có dấu *.' },
      ],
      statuses: [
        { name: 'Hoạt động', meaning: 'Tài khoản đăng nhập được bình thường.' },
        { name: 'Đã khóa', meaning: 'Không đăng nhập được — dùng nút khoá/mở khoá theo dòng để chuyển đổi.' },
      ],
      tags: ['tạo tài khoản', 'người dùng', 'phân quyền', 'loại nhân viên'],
      sourceRefs: ['src/modules/pages/Admin/UsersPage.tsx'],
    },
    {
      id: 'admin-quan-ly-kho',
      title: 'Tạo và xoá kho',
      roles: ['admin'],
      purpose: 'Nơi DUY NHẤT tạo thêm kho vật lý mới hoặc xoá kho — Giám đốc/Thủ kho chỉ xem được, không tạo/xoá được.',
      screenshot: '/guide-screens/admin-quan-ly-kho.png',
      mock: {
        title: 'Tạo kho mới',
        formFields: ['Loại kho *', 'Tên kho *', 'Thủ kho phụ trách'],
        buttons: ['Tạo kho'],
      },
      tables: [
        {
          title: 'Từng ô khi tạo kho',
          columns: ['Ô', 'Bắt buộc', 'Điền gì'],
          rows: [
            ['Loại kho', 'Có', 'Một trong 3 nhóm: Phôi-Hàn-Sơn / Phụ kiện / Thành phẩm. Thường chỉ cần tạo thêm kho Thành phẩm — 9 kho chính đã có sẵn.'],
            ['Tên kho', 'Có', 'Có gợi ý sẵn, sửa được.'],
            ['Thủ kho phụ trách', 'Không', 'Chọn một tài khoản Kho có sẵn để gán ngay. Danh sách chỉ gồm người CHƯA phụ trách kho nào.'],
          ],
        },
        {
          title: 'Trong chi tiết một kho',
          columns: ['Chỗ', 'Có gì', 'Lưu ý'],
          rows: [
            ['Tab "Tồn kho"', 'Mã vật tư / Tên / Nhóm / Quy cách / ĐVT / Tồn / Khả dụng.', 'Các kho Phôi, Hàn, Sơn có thêm cột "Chiều dài" theo cỡ cây. Sao chép vật tư Sắt sang kho khác thì không nhập tồn ban đầu ở đó, nhập ở "Sửa tồn".'],
            ['Tab "Lịch sử Nhập/Xuất"', 'Mọi lần nhập, xuất, điều chỉnh của kho.', 'Dòng điều chỉnh / kiểm kê hiện "Người sửa: <tên>" ở cột Ghi chú; dòng tồn đầu kỳ do hệ thống ghi thì hiện "Người sửa: —".'],
            ['"Thêm vật tư" / "Sao chép vật tư từ kho khác"', 'Đưa vật tư vào kho mới mà không phải khai lại danh mục từ đầu.', '—'],
            ['Con số ở cột "Tồn" (gạch chân chấm)', 'Sửa nhanh số tồn: bấm vào số, nhập số mới và xác nhận.', 'Hệ thống ghi một bút toán điều chỉnh vào lịch sử kho. Kho ảo của hệ thống thì không sửa được. Vật tư Sắt: hộp xác nhận có ô "Chiều dài cây (mm)" để chọn tồn thuộc cây nào; dòng đã có ô chiều dài thì sửa đúng ô đó. Hàng tính theo cái, tấm, gói… (đơn vị đếm) thì số tồn mới phải là số nguyên.'],
            ['Dòng vàng "N dòng tồn lẻ cần kiểm đếm" (tab "Tồn kho")', 'Các dòng hàng tính theo đơn vị đếm mà tồn đang lẻ (vd 17,24 cái), thường do số cũ trước khi áp quy định số nguyên.', 'Đếm lại hàng thật rồi bấm "Chỉnh về N" (hoặc bấm vào số tồn) để chỉnh về số nguyên. Tồn còn lẻ thì phần lẻ không xuất được.'],
            ['"Xoá kho"', 'Xoá một kho phụ không còn dùng.', 'Chỉ hiện với kho không nằm trong 7 kho cố định và các kho ảo. Không hoàn tác được.'],
          ],
        },
      ],
      stepsTitle: 'Tạo kho mới',
      steps: [
        'Bấm "Tạo kho mới".',
        'Chọn Loại kho, đặt Tên kho, tuỳ chọn chọn Thủ kho phụ trách.',
        { text: 'Bấm "Tạo kho".', critical: true },
        'Mở kho vừa tạo, dùng "Sao chép vật tư từ kho khác" hoặc "Thêm vật tư" để có danh mục vật tư cho kho.',
      ],
      result: 'Tạo: kho mới hoạt động độc lập như kho gốc cùng gia đình. Xoá: kho và (các) tài khoản đang được gán phụ trách kho đó bị xoá cùng lúc — không thể hoàn tác.',
      warnings: [
        '7 kho cố định (Phôi, Hàn, Sơn Phú An; Phôi, Hàn Phước An; Phụ kiện; Thành phẩm gốc) và các kho ảo hệ thống được bảo vệ — không xoá/đổi mã được.',
        'Nếu kho còn vật tư/tồn kho tham chiếu, thao tác xoá sẽ thất bại toàn bộ (không xoá dở dang) — phải xử lý hết dữ liệu liên quan trước.',
        'Chọn một thủ kho đang phụ trách kho khác làm "Thủ kho phụ trách" của kho mới sẽ CHUYỂN kho chính của họ sang kho mới (form có cảnh báo trước khi tạo). Muốn họ giữ cả 2 kho thì dùng ô "Giữ thêm kho" ở Admin > Người dùng.',
      ],
      commonErrors: [
        { issue: '"Kho ... đã tồn tại"', cause: 'Mã kho bị trùng (hiếm gặp vì mã tự sinh).', fix: 'Thử tạo lại.' },
        { issue: '"Kho ... là kho hệ thống, không thể xoá" / "...không thể đổi tên"', cause: 'Cố xoá/đổi tên một trong 7 kho cố định hoặc một kho ảo của hệ thống.', fix: 'Không thao tác được với các kho này — đây là giới hạn có chủ đích.' },
      ],
      tags: ['tạo kho', 'xoá kho', 'quản lý kho', 'sao chép vật tư'],
      sourceRefs: ['src/modules/pages/Manufacturing/MfgWarehousesPage.tsx'],
    },
    {
      id: 'admin-kiem-ke-ton-doan',
      title: 'Tồn đoạn kho Phôi và kiểm kê đoạn',
      roles: ['admin'],
      purpose: 'Xem số đoạn sắt đã cắt đang nằm ở từng kho Phôi và ghi kiểm kê đoạn thay thủ kho khi cần. Mục này nằm ở menu bên trái của Quản trị, tên "Tồn đoạn kho Phôi".',
      steps: [
        'Mở menu "Tồn đoạn kho Phôi". Ô chọn kho liệt kê mọi kho Phôi đang hoạt động (cả Phú An và Phước An).',
        'Đếm thực tế số đoạn của một mã đoạn, bấm "Kiểm kê" ở dòng đó.',
        { text: 'Nhập SỐ ĐẾM ĐƯỢC (không phải số chênh), ghi chú (bắt buộc), xem dòng "Chênh" rồi bấm "Ghi kiểm kê".', critical: true },
        'Nếu số đếm ít hơn phần đang giữ cho lệnh, hộp hiện dòng vàng "Số đếm ít hơn phần đang giữ cho lệnh — Hàn / Sơn sẽ thiếu đoạn (ghi sổ báo vượt)." Đếm lại cho chắc trước khi ghi; vẫn ghi được nếu số đếm đúng.',
        'Xem lại lần kiểm kê: Quản trị > Quản lý kho > chọn kho Phôi > tab "Lịch sử Nhập/Xuất". Dòng kiểm kê ghi phần chênh, đối ứng "Cân đối tồn kho", và dòng "Người sửa: <tên người ghi>" ngay dưới ô Ghi chú.',
        'Cách đọc ba cột Tồn / Giữ cho lệnh / Dư giống màn của thủ kho Phôi: xem bài "Tồn đoạn & kiểm kê đoạn (kho Phôi)" ở phần Kho.',
      ],
      result: 'Số đoạn trên phần mềm khớp số đếm thực tế; phần chênh ghi vào Lịch sử kho với đối ứng "Cân đối tồn kho", có tên người ghi. Màn của người khác đang mở tự tải lại số mới.',
      warnings: [
        'Màn có hai băng cảnh báo: băng đỏ "Có tồn âm" (số đoạn cũ chưa được chuyển đổi — báo IT) và băng vàng "Dư âm" (đoạn giữ cho lệnh nhiều hơn tồn thật — Hàn / Sơn của lệnh đó sẽ thiếu đoạn, phần thiếu ghi vào Sổ báo vượt đoạn).',
        'Ghi kiểm kê đoạn bị chặn cho tới khi IT chuyển đổi dữ liệu đoạn cũ, kể cả với Admin: bấm "Ghi kiểm kê" sẽ hiện câu "Chưa ghi kiểm kê đoạn được: dữ liệu đoạn cũ chưa được chuyển sang cách quản theo lệnh, số nhập bây giờ sẽ bị xoá khi chuyển. Báo IT chuyển đổi xong rồi nhập lại số đếm".',
        'Không có nút thêm mã đoạn mới. Mã đoạn chưa có dòng trên màn thì báo IT.',
      ],
      commonErrors: [
        { issue: '"Chưa ghi kiểm kê đoạn được: dữ liệu đoạn cũ chưa được chuyển sang cách quản theo lệnh, số nhập bây giờ sẽ bị xoá khi chuyển. Báo IT chuyển đổi xong rồi nhập lại số đếm"', cause: 'Dữ liệu đoạn cũ chưa được chuyển sang cách quản đoạn theo lệnh; nếu ghi bây giờ, lượt chuyển đổi sau sẽ xoá số đếm này.', fix: 'Báo IT chuyển đổi xong rồi nhập lại số đếm.' },
        { issue: '"Tồn ... vừa đổi (... → ...) - tải lại rồi nhập lại số đếm"', cause: 'Trong lúc bạn đếm, có người khác kiểm kê hoặc Hàn / Sơn báo làm tồn đổi.', fix: 'Tải lại trang, đếm lại nếu cần, nhập lại số đếm.' },
      ],
      tags: ['tồn đoạn', 'kiểm kê đoạn', 'kho phôi', 'admin', 'mã đoạn'],
      sourceRefs: ['src/modules/pages/Admin/AdminApp.tsx', 'src/modules/pages/Phoi/KhoPhoiPage.tsx'],
    },
    {
      id: 'admin-nhom-vat-tu',
      title: 'Nhóm vật tư — tạo, sửa, xoá nhóm',
      roles: ['admin'],
      purpose: 'Nhóm vật tư là khung phân loại mà mọi vật tư phải thuộc về. Chỉ Admin tạo/sửa/xoá được nhóm; tài khoản Quản lý vật tư chỉ chọn nhóm có sẵn khi khai vật tư.',
      screenshot: '/guide-screens/admin-nhom-vat-tu.png',
      mock: {
        title: 'Thêm nhóm vật tư',
        formFields: ['Tên nhóm vật tư *', 'Tiền tố mã vật tư *'],
        buttons: ['Hủy', 'Lưu'],
      },
      tables: [
        {
          title: 'Hai ô trên form',
          columns: ['Ô', 'Bắt buộc', 'Quy tắc', 'Ví dụ'],
          rows: [
            ['Tên nhóm vật tư', 'Có', 'Tên hiển thị của nhóm.', 'Keo dán'],
            ['Tiền tố mã vật tư', 'Có', 'Tự gợi ý theo tên, sửa được. 2-8 ký tự, chỉ chữ IN HOA A-Z và số, không trùng nhóm khác. Dùng để tự sinh mã cho vật tư trong nhóm.', 'SAT → SAT-001, SAT-002...'],
          ],
        },
      ],
      steps: [
        'Vào Danh mục hệ thống > tab "Nhóm vật tư", bấm "Thêm nhóm vật tư".',
        'Nhập "Tên nhóm vật tư" và kiểm tra "Tiền tố mã vật tư".',
        'Bấm "Lưu".',
      ],
      result: 'Nhóm mới xuất hiện ở ô chọn "Nhóm vật tư" của form Vật tư và ở dãy nút lọc phía trên bảng Vật tư.',
      warnings: [
        '6 nhóm hệ thống (Sắt, Dây, Đinh, Tán rút, Nút nhựa, Vật tư khác) gắn với các luồng định mức và mua hàng — vật tư thuộc nhóm tự tạo sẽ KHÔNG hiện ở các tab định mức đó. Chỉ tạo nhóm mới khi thật sự cần một cách phân loại khác.',
        'Xoá một nhóm không xoá vật tư trong nhóm, nhưng các vật tư đó trở thành "không có nhóm" và biến mất khỏi mọi ô chọn định mức cho tới khi được gán nhóm khác.',
      ],
      commonErrors: [
        { issue: '"Tiền tố mã phải 2-8 ký tự, chỉ chữ IN HOA A-Z và số"', cause: 'Tiền tố có chữ thường, dấu hoặc ký tự đặc biệt.', fix: 'Sửa lại đúng định dạng.' },
      ],
      tags: ['nhóm vật tư', 'tiền tố mã', 'material group'],
      sourceRefs: ['src/modules/pages/Admin/masterData/MaterialGroupsPage.tsx'],
    },
    ...materialsCatalogArticles.map(withMaterialShot),
    withMaterialShot(materialsRoleArticle),
    {
      id: 'admin-danh-muc-khac',
      title: 'Danh mục hệ thống khác: Nhà cung cấp, Khách hàng, Định mức vật tư thành phẩm, Điểm đan, Lý do lỗi',
      roles: ['admin'],
      purpose: 'Khai báo các danh mục nền còn lại dùng chung cho nhiều phân hệ nghiệp vụ.',
      screenshot: '/guide-screens/admin-danh-muc-khac.png',
      mock: {
        title: 'Thêm nhà cung cấp',
        formFields: ['Tên nhà cung cấp *', 'Điện thoại', 'Đang hoạt động'],
        buttons: ['Lưu'],
      },
      tables: [
        {
          title: 'Năm danh mục',
          columns: ['Danh mục', 'Khai gì', 'Dùng ở đâu'],
          rows: [
            ['Nhà cung cấp', 'Tên (bắt buộc), Điện thoại, trạng thái hoạt động. Khung "Số đơn đặt hàng theo nhà cung cấp" bên dưới: nhập số đơn cuối cùng phòng mua đã dùng với từng nhà cung cấp trong năm (vd đã tới đơn 52 thì nhập 52), đơn tạo tiếp trên hệ thống sẽ là 53. Không nhập được số nhỏ hơn số hệ thống đã cấp.', 'Mua hàng chọn nhà cung cấp khi tạo đơn đặt hàng; hệ thống cấp số đơn theo từng nhà cung cấp.'],
            ['Khách hàng bán hàng / Khách hàng xuất khẩu', 'Thông tin khách hàng. Hai màn dùng chung một bảng dữ liệu nhưng khai các ô khác nhau — lưu ý khi tra cứu chéo.', 'Sales chọn khách hàng khi tạo đơn.'],
            ['Định mức vật tư thành phẩm', '"1 vật tư vào cắt ra N vật tư ra" (VD thanh nhôm → chân nhôm).', 'Tính nguyên liệu cho Sắt nhóm con "Vật tư thành phẩm". Xem bài cùng tên ở nhóm Sản xuất của trang hướng dẫn chung (/guide).'],
            ['Điểm đan', 'Mã/Tên điểm đan (bắt buộc), Tên đầy đủ, điện thoại, địa chỉ, trạng thái hoạt động.', 'Thủ kho Sơn chọn khi lập phiếu xuất đan, thủ kho Thành phẩm khi nhập đan. Thủ kho Phụ kiện cũng tự thêm được ở "Quản lý điểm đan".'],
            ['Lý do lỗi', 'Nội dung lỗi và công đoạn (Phôi/Hàn/Sơn).', 'KCS chọn khi chấm lỗi.'],
          ],
        },
      ],
      steps: [],
      result: 'Các danh mục này sẵn sàng để chọn ở đúng màn nghiệp vụ tương ứng (Mua hàng chọn NCC, Sales chọn khách hàng, Kho chọn điểm đan, KCS chọn lý do lỗi).',
      warnings: ['Đây là dữ liệu nền dùng chung — sửa/xoá tại đây ảnh hưởng tới mọi phân hệ đang tham chiếu.'],
      commonErrors: [
        { issue: 'Xoá Nhà cung cấp/Nhóm vật tư xong các vật tư liên quan mất tên nhóm/NCC', cause: 'Xoá danh mục không kiểm tra ràng buộc — các bản ghi liên quan chỉ mất liên kết, không bị xoá theo.', fix: 'Cân nhắc kỹ trước khi xoá danh mục đang được tham chiếu.' },
      ],
      tags: ['nhà cung cấp', 'khách hàng', 'điểm đan', 'lý do lỗi', 'danh mục'],
      sourceRefs: ['src/modules/pages/Admin/MasterDataPage.tsx'],
    },
    {
      id: 'admin-sua-sku-phoi',
      title: 'Sửa SKU đợt Phôi (gán lại SKU cho đợt cắt nhầm)',
      roles: ['admin'],
      purpose: 'Sửa lại SKU khi Tổ Phôi gán nhầm SKU cho một đợt cắt/uốn/dập — chỉ Admin sửa lại được vì Phôi chỉ gán được một lần.',
      preconditions: ['Áp dụng cho PI có từ 2 SKU trở lên (PI 1 SKU thì mọi đợt tự tính đúng cho SKU đó, không cần sửa).'],
      screenshot: '/guide-screens/admin-sua-sku-phoi.png',
      mock: {
        title: 'Sửa SKU đợt Phôi',
        columns: ['Đợt', 'SKU hiện tại', 'Sửa SKU'],
        rows: [['Đợt #12', 'GHE-001', '▾ Chọn SKU mới…']],
        buttons: ['Đổi'],
      },
      steps: [
        'Chọn PI cần sửa.',
        'Ở bảng "Các đợt Phôi", chọn SKU mới ở dropdown "Sửa SKU" cho đúng đợt, bấm "Đổi".',
        { text: 'Xác nhận trong hộp thoại.', critical: true },
      ],
      result: 'Đợt Phôi được gán lại đúng SKU; lịch sử đổi được ghi lại và hiển thị ngay bên dưới bảng.',
      commonErrors: [
        { issue: '"Không đổi được SKU"', cause: 'Lỗi từ máy chủ khi lưu thay đổi.', fix: 'Kiểm tra lại và thử lại.' },
      ],
      tags: ['sửa sku phôi', 'gán lại sku', 'cut bundle'],
      sourceRefs: ['src/modules/pages/Admin/PhoiSkuAdminPage.tsx'],
    },
    {
      id: 'admin-sua-dinh-muc-sku',
      title: '"Sửa định mức SKU" — ghi đè định mức của SKU đã duyệt',
      roles: ['admin'],
      purpose: 'Sửa định mức mảnh hoặc định mức chi tiết (Sơn/Phụ kiện/Bao bì) của 1 SKU ngay cả khi đã qua KHSX/Sếp duyệt — không cần gửi lại và chờ duyệt lại như luồng bình thường.',
      preconditions: ['Chỉ Admin thấy menu này và ghi đè được — Chuyên viên định mức mảnh/chi tiết vẫn theo đúng luồng duyệt bình thường.'],
      screenshot: '/guide-screens/admin-sua-dinh-muc-sku.png',
      mock: { title: 'Sửa định mức SKU', buttons: ['Định mức mảnh', 'Định mức chi tiết'] },
      steps: [
        'Mở Admin > "Sửa định mức SKU", chọn "Định mức mảnh" hoặc "Định mức chi tiết" — 2 màn này tái dùng nguyên giao diện nhập định mức của Chuyên viên định mức (Sắt / Chi tiết), chỉ khác là không bị khoá khi SKU đã duyệt.',
        'Chọn SKU cần sửa — kể cả SKU mang nhãn "✓ Đã duyệt (Admin ghi đè)" cũng hiện ở đây (tài khoản Chuyên viên định mức không thấy SKU đã duyệt trong danh sách của họ).',
        'Sửa mảnh/vật tư như bình thường.',
        { text: 'Bấm nút ở cuối trang — với SKU đã duyệt, nút ghi rõ "Ghi đè định mức →" (khác "Gửi phê duyệt →" của luồng thường) để tránh bấm nhầm.', critical: true },
      ],
      result: 'Định mức được ghi đè ngay lập tức, không qua bước chờ KHSX/Sếp duyệt lại; SKU vẫn mang nhãn "Admin ghi đè" để phân biệt với định mức duyệt theo luồng thường.',
      warnings: [
        'Hành động ghi đè không có bước "từ chối" để lùi lại như luồng duyệt thường — sửa sai thì phải vào sửa lại lần nữa.',
        'SKU chưa từng duyệt (đang "Có thể nhập", "Chờ duyệt" hoặc "Bị từ chối") thì màn này hoạt động y hệt tài khoản Chuyên viên định mức, không có gì khác biệt.',
        'Với SKU có tick màu dây/màu vải nệm: không gỡ được tick của một màu đang nằm trên dòng đơn chưa giao hết — hệ thống chặn (409) và nêu mã vật tư cùng mã đơn đang dùng. Chờ các đơn đó giao xong rồi mới gỡ.',
      ],
      tags: ['ghi đè định mức', 'sửa định mức sku', 'sku đã duyệt'],
      sourceRefs: ['src/modules/pages/Admin/SkuQuotaAdminPage.tsx'],
    },
    {
      id: 'admin-tep-dinh-kem',
      title: 'Quản lý tệp đính kèm — sửa/xoá bằng chứng đã tải lên',
      roles: ['admin'],
      purpose: 'Sửa sai khi lỡ tải nhầm ảnh/file bằng chứng ở 3 nơi vốn chỉ tạo mới, không tự sửa/xoá được trong luồng nghiệp vụ bình thường: ảnh lỗi KCS, ảnh lỗi chuyền kiểm kho, phiếu Giám đốc đã ký duyệt mua hàng.',
      screenshot: '/guide-screens/admin-tep-dinh-kem.png',
      mock: { title: 'Quản lý tệp đính kèm', buttons: ['KCS', 'Kho', 'Mua hàng', 'Thay file', 'Xóa file'] },
      tables: [
        {
          title: 'Ba tab',
          columns: ['Tab', 'Chứa gì', 'Xoá thì ảnh hưởng gì'],
          rows: [
            ['KCS', 'Ảnh lỗi kiểm chất lượng.', 'Mất ảnh bằng chứng của lần chấm lỗi đó.'],
            ['Kho', 'Ảnh lỗi chuyền kiểm.', 'Mất ảnh bằng chứng của lần chuyền kiểm đó.'],
            ['Mua hàng', 'File phiếu Giám đốc đã ký duyệt mua.', 'Chỉ mất bằng chứng lịch sử. Không ảnh hưởng việc Kho nhận hàng, vì bước nhận hàng không đọc file này.'],
          ],
        },
      ],
      steps: [
        'Chọn đúng tab theo bảng trên.',
        { text: 'Bấm "Đổi ảnh/Thay file" để thay bằng file mới, hoặc "Xóa ảnh/Xóa file" để xoá hẳn — xác nhận trong hộp thoại "Không thể hoàn tác".', critical: true },
      ],
      result: 'Bằng chứng được cập nhật hoặc xoá; mọi thao tác được ghi lại vào nhật ký thật của hệ thống.',
      warnings: [
        'Chỉ dùng tính năng này khi thật sự cần — hành động không thể hoàn tác.',
      ],
      tags: ['tệp đính kèm', 'xoá ảnh lỗi', 'xoá file duyệt mua'],
      sourceRefs: ['src/modules/pages/Admin/AttachmentsPage.tsx'],
    },
    {
      id: 'admin-cat-sat-tinh-lai',
      title: '"Module nghiệp vụ" > Cắt sắt — nút "Tính lại" (thao tác thật, không chỉ xem)',
      roles: ['admin'],
      purpose: 'Gọi lại công cụ tính phương án cắt sắt (solver) khi phương án bị lỗi hoặc cần xử lý — hầu hết các tab khác trong "Module nghiệp vụ" chỉ để tra cứu, riêng tab này có thao tác ghi thật.',
      preconditions: ['Phương án cắt đang ở trạng thái cần xử lý (hiện nút "Tính lại").'],
      screenshot: '/guide-screens/admin-cat-sat-tinh-lai.png',
      mock: {
        title: 'Cắt sắt',
        columns: ['Mã PO', 'SKU / Sản phẩm', 'Trạng thái', 'Tổng số cây', 'Hao hụt %', 'Ngày yêu cầu', 'Thao tác'],
        rows: [['PO-2026-014', 'GHE-001 — Ghế ăn mây nhựa', 'Cần xử lý', '—', '—', '01/10/2026 09:10', 'Tính lại']],
        buttons: ['Tính lại'],
      },
      steps: [
        'Bấm một dòng để mở "Chi tiết đề xuất cắt sắt": từng loại sắt Khả thi/Không khả thi, Số cây, Hao hụt %, Chiều dài (có nhãn "⚠ đặt riêng" nếu không phải cây chuẩn), thời gian giải.',
        { text: 'Bấm "Tính lại" trên dòng cần xử lý — xác nhận "Gọi lại solver cho ... — kết quả cũ (nếu có) sẽ được thay thế bằng phương án mới."', critical: true },
      ],
      result: 'Hệ thống tính lại phương án cắt sắt mới cho PO/PI đó, thay thế kết quả cũ.',
      warnings: [
        'Đừng nhầm đây là "chỉ xem" như các tab còn lại trong "Module nghiệp vụ" — đây là hành động THẬT, kích hoạt lại việc tính toán.',
      ],
      commonErrors: [
        { issue: '"Lỗi tính lại"', cause: 'Solver gặp lỗi hoặc dữ liệu đầu vào không hợp lệ.', fix: 'Kiểm tra lại dữ liệu định mức/tồn kho liên quan trước khi thử lại.' },
      ],
      tags: ['tính lại phương án cắt', 'solver', 'cutting proposal retry'],
      sourceRefs: ['src/modules/pages/Admin/businessData/CuttingProposalsPage.tsx'],
    },
    {
      id: 'admin-lam-thay-nghiep-vu',
      title: '"Làm thay nghiệp vụ" — tạo đơn hàng, tạo lệnh sản xuất thay Kinh doanh / Kế hoạch sản xuất',
      roles: ['admin'],
      purpose: 'Khi cần, Quản trị viên tạo đơn hàng và lệnh sản xuất ngay bằng tài khoản Quản trị, không phải đăng nhập tài khoản Kinh doanh hay Kế hoạch sản xuất. Admin dùng đúng màn của hai phân hệ đó, không có màn riêng.',
      preconditions: ['Mọi tài khoản Quản trị đều có quyền này, không cần bật thêm.'],
      tables: [
        {
          title: 'Admin làm thay được việc gì',
          columns: ['Việc', 'Admin làm thay', 'Người làm chính'],
          rows: [
            ['Tạo, sửa, huỷ đơn hàng', 'Được', 'Kinh doanh'],
            ['Tạo lệnh từ phương án cắt (gộp nhiều SKU hoặc cắt riêng 1 SKU), điền số LSX, chọn kho thành phẩm, "Gửi Sếp", "Trả lệnh về"', 'Được', 'Kế hoạch sản xuất'],
            ['"Tính lại theo xưởng", "Trả lại" phương án cắt, bấm "Đã kiểm" sau khi đổi xưởng', 'Được', 'Kế hoạch sản xuất'],
            ['Tính phương án cắt sắt ở "Tối ưu cắt sắt"', 'Không', 'Quản lý sản xuất'],
            ['Duyệt hoặc trả lại lệnh', 'Không', 'Giám đốc'],
          ],
        },
      ],
      steps: [
        'Ở menu Quản trị, mở nhóm "Làm thay nghiệp vụ": chọn "Bán hàng" để làm việc của Kinh doanh, chọn "Kế hoạch sản xuất" để làm việc của Kế hoạch sản xuất.',
        'Khi đang làm thay, thanh trên hiện "Đang làm thay bằng tài khoản Quản trị". Tải lại trang thì vẫn ở phân hệ đang làm.',
        'Xong việc, bấm "Về Quản trị" ở thanh trên (hoặc nút ở đầu menu).',
        'Cách làm từng bước: khi đang ở phân hệ "Bán hàng" hoặc "Kế hoạch sản xuất", bấm nút "?" ở thanh trên để mở hướng dẫn chung, mở nhóm bài ở mục "Dành cho bạn", kéo xuống cuối danh sách rồi chọn bài "Admin làm thay Bán hàng (Kinh doanh)" hoặc "Admin làm thay Kế hoạch sản xuất (tạo lệnh sản xuất)"; hoặc gõ "làm thay" vào ô tìm (Ctrl K).',
      ],
      stepsStyle: 'bullets',
      result: 'Đơn hàng và lệnh đi đúng luồng như khi Kinh doanh / Kế hoạch sản xuất làm; lệnh vẫn phải chờ Giám đốc duyệt. Nhật ký hoạt động ghi tài khoản Quản trị là người làm.',
      warnings: [
        'Chỉ hai phân hệ "Bán hàng" và "Kế hoạch sản xuất" mở được từ Quản trị; các phân hệ khác Admin không vào.',
        'Hệ thống không gửi thêm tin vì Admin làm thay. Giám đốc duyệt hay trả lại lệnh thì Kế hoạch sản xuất vẫn nhận tin như cũ.',
        'Không gán cùng lúc vai Quản trị và Giám đốc cho một tài khoản: tài khoản đó sẽ tự duyệt được lệnh mình vừa gửi.',
      ],
      tags: ['làm thay', 'làm thay nghiệp vụ', 'tạo đơn hộ', 'tạo lệnh hộ', 'về quản trị', 'admin tạo đơn', 'admin tạo lệnh'],
      sourceRefs: [
        'src/modules/pages/Admin/AdminApp.tsx',
        'src/components/moduleSelectorAccess.ts',
        'src/components/shell/AdminActingChip.tsx',
      ],
    },
    {
      id: 'admin-ton-chung',
      title: 'Công thức quy đổi — bật "Theo tồn chung" và nút "Tính mua tồn chung"',
      roles: ['admin'],
      purpose: 'Chốt, pat có thể quản theo tồn chung của từng xưởng thay vì theo lệnh: Phôi báo cắt không chọn lệnh, Hàn báo mảnh thì phần mềm tự trừ, phần mềm tự mua gộp sắt phi / la tấm. Chỉ Admin bật / tắt.',
      preconditions: ['Thủ kho đã đếm tồn đầu kỳ sắt phi, la tấm, chốt, pat của từng kho xưởng.'],
      steps: [
        'Vào Danh mục hệ thống > Định mức vật tư thành phẩm. Cột "Tồn chung" cho biết công thức đang theo lệnh hay "Bật từ" giờ nào.',
        'Bấm sửa công thức chốt / pat, tick "Theo tồn chung", lưu. Công thức đã bật không còn báo cắt và xuất theo lệnh; Phôi báo ở khối "Chốt, pat — tồn chung".',
        { text: 'Sau khi bật, bấm "Tính mua tồn chung" ở đầu bảng để phần mềm tính và ghi dòng mua cho từng xưởng. Kết quả hiện theo xưởng: cần, có sẵn, đang về, thêm bao nhiêu. Bấm lại nhiều lần không bị mua trùng.', critical: true },
      ],
      result: 'Chốt, pat chạy theo tồn chung của xưởng; số mua gộp hiện ở Lệnh mua vật tư với nhãn "Mua tồn chung".',
      warnings: [
        'Công thức có vật tư ra đang tick "đi kèm đan" ở SKU nào thì không bật được; phần mềm nêu mã SKU để sửa trước.',
        'Muốn tắt: chỉ tắt được khi tồn chung đã về 0 và không còn dòng mua tồn chung chưa xong.',
        'Nút "Tính mua tồn chung" báo lỗi xưởng nào thì chỉ xưởng đó chưa xong, các xưởng khác đã ghi; sửa nguyên nhân rồi bấm lại.',
      ],
      commonErrors: [
        { issue: '"Không bật tồn chung được: … đang tick "đi kèm đan" ở SKU …"', cause: 'Vật tư ra còn dòng định mức "đi kèm đan".', fix: 'Bỏ tick ở các SKU được nêu rồi bật lại.' },
        { issue: '"Không tắt tồn chung được: … còn tồn hoặc còn dòng mua tồn chung chưa xong"', cause: 'Còn tồn hoặc dòng mua đang mở.', fix: 'Đưa tồn về 0 (kho kiểm kê) và chờ dòng mua xong rồi tắt.' },
        { issue: 'Tin báo "mua gộp tồn chung tính chưa xong"', cause: 'Huỷ lệnh hoặc đóng phần thiếu xong nhưng phần mềm chưa tính lại được số mua chung của xưởng.', fix: 'Bấm vào tin để mở đúng bảng này, bấm "Tính mua tồn chung". Tính xong mọi xưởng thì tin tự đóng; số mua thừa của lệnh đã huỷ / Kết thúc được giảm.' },
        { issue: '"Tính mua tồn chung chưa xong ở …"', cause: 'Một xưởng chưa tính được (ví dụ chưa có kho cùng loại).', fix: 'Xử lý theo câu lỗi rồi bấm lại.' },
      ],
      tags: ['tồn chung', 'chốt', 'pat', 'công thức quy đổi', 'tính mua'],
      sourceRefs: ['src/modules/pages/Admin/masterData/MaterialYieldRecipesPage.tsx'],
    },
    {
      id: 'admin-thong-bao',
      title: 'Gửi thông báo chung',
      roles: ['admin'],
      purpose: 'Soạn tay một thông báo chung (lịch nghỉ, thay đổi quy trình...) gửi tới một nhóm người dùng. Thông báo về từng lệnh sản xuất/đơn hàng cụ thể do hệ thống tự phát, không tạo ở đây.',
      screenshot: '/guide-screens/admin-thong-bao.png',
      mock: {
        title: 'Tạo thông báo chung',
        formFields: ['Tiêu đề', 'Nội dung', 'Đối tượng nhận'],
        buttons: ['Hủy', 'Gửi thông báo'],
      },
      steps: [
        'Bấm "Tạo thông báo", nhập Tiêu đề, Nội dung, chọn Đối tượng nhận (Tất cả / Giám đốc / Nhân viên kho / Quản lý sản xuất).',
        { text: 'Bấm "Gửi thông báo".', critical: false },
        'Theo dõi ở bảng bên dưới: Tiêu đề / Nội dung / Đối tượng / Đã đọc / Thời gian.',
      ],
      result: 'Người dùng thuộc đối tượng nhận thấy thông báo ở chuông thông báo của họ (loại "Thông báo chung").',
      warnings: ['Không có nút Sửa/Xoá thông báo sau khi đã gửi.'],
      tags: ['thông báo', 'notification'],
      sourceRefs: ['src/modules/pages/Admin/NotificationsPage.tsx'],
    },
    {
      id: 'admin-cau-hinh-qr-ip',
      title: '"Cấu hình hệ thống" — tem QR và đăng nhập công nhân',
      roles: ['admin'],
      purpose: 'Công nhân không còn quét tem QR; tem QR của máy giờ để người thống kê quét mở nhanh màn Nhập sản lượng, nên địa chỉ in trên tem vẫn phải đúng địa chỉ trang web đang dùng. Bài này còn nói về giới hạn mạng đăng nhập của công nhân (không dùng).',
      screenshot: '/guide-screens/admin-cau-hinh-qr-ip.png',
      steps: [
        'Mở Admin > "Cấu hình hệ thống". Ô "Địa chỉ ERP dùng cho tem QR máy xưởng" (nếu có) phải là địa chỉ trang web đang dùng: tem in ra để người thống kê quét mở nhanh màn Nhập sản lượng.',
        'Giới hạn mạng cho tài khoản công nhân (chỉ cho đăng nhập khi nối Wi-Fi công ty) hiện KHÔNG dùng nên mục này được ẩn. Nếu màn vẫn hiện ô "Mạng công ty được phép đăng nhập (công nhân)" thì đang còn IP khai từ trước: xoá hết các dòng rồi bấm Lưu để tắt, mục sẽ tự ẩn.',
      ],
      result: 'Công nhân đăng nhập được từ mọi mạng (Wi-Fi công ty hay 4G) bằng tên đăng nhập và mật khẩu do QLSX đặt.',
      warnings: [
        'Tem QR đã dán ở máy giữ nguyên: người thống kê quét tem để mở sẵn máy ở mục Nhập sản lượng; công nhân không quét. Đổi địa chỉ trang web thì phải in lại tem.',
        'Không giới hạn mạng thì tài khoản công nhân vẫn được bảo vệ bằng mật khẩu (tối thiểu 8 ký tự, sai 5 lần khoá 15 phút), và số được nhập thay chỉ được tính sau khi KCS duyệt.',
      ],
      tags: ['tem qr', 'địa chỉ tem qr', 'giới hạn ip', 'mạng công ty', 'cấu hình hệ thống'],
      sourceRefs: ['src/modules/pages/Admin/SystemConfigPage.tsx'],
    },
    {
      id: 'admin-nhat-ky-canh-bao',
      title: 'Lưu ý về "Tổng quan", "Nhật ký hoạt động", "Văn phòng phẩm" và "Tình trạng hệ thống"',
      roles: ['admin'],
      purpose: 'Hiểu đúng phạm vi và giới hạn của các màn quản trị dễ gây hiểu nhầm nhất.',
      tables: [
        {
          title: 'Bốn màn và giới hạn của từng màn',
          columns: ['Màn', 'Để làm gì', 'Giới hạn cần biết'],
          rows: [
            ['Tổng quan', 'Số liệu tham khảo: tổng người dùng theo vai trò, hoạt động gần đây, số đơn hàng bán / lệnh sản xuất (PI) / nhà cung cấp.', 'Không thao tác gì ở đây.'],
            ['Văn phòng phẩm', 'Chọn một kho ở ô "Chọn kho" để xem và quản lý vật tư văn phòng của đúng kho đó.', 'Thao tác giống hệt tab "Văn phòng phẩm" của Thủ kho.'],
            ['Nhật ký hoạt động', 'Ghi lại các thao tác thêm/sửa/xoá ở Admin (Người dùng, Danh mục hệ thống...).', 'Không phải nhật ký kỹ thuật của máy chủ. Dữ liệu lưu trên máy chủ, xem được từ mọi máy, không mất khi xoá bộ nhớ đệm. Việc sửa/xoá tệp đính kèm không hiện ở đây; việc đổi SKU đợt Phôi có bảng "Lịch sử đổi SKU" riêng.'],
            ['Tình trạng hệ thống > "Kiểm tra dữ liệu"', 'Máy chủ tự kiểm DỮ LIỆU THẬT 2 lần mỗi ngày (khoảng 0 giờ và 12 giờ; máy chủ đang nghỉ thì kiểm lúc người đầu tiên mở app) và khi bấm "Kiểm ngay": tồn kho lệch sổ cái, tồn âm, hàng đang giữ nhiều hơn tồn, PI đã Kết thúc còn giữ hàng dư hoặc còn đơn mua nhận dở, PI có lệnh mà thiếu đề xuất mua, mốc thời gian sai thứ tự, vật tư mua chưa gán "Nhân viên mua hàng" (không tính vật tư thành phẩm như Chân nhôm). Từ 21/12 kiểm thêm việc bị treo quá lâu (phiếu xuất kho chờ ký / phiếu chuyển kho chờ nhận quá 2 ngày, đợt chờ KCS quá 24 giờ kể cả đợt KCS chưa bấm Chấm, lượt tính cắt treo quá 30 phút, lệnh chờ Sếp duyệt quá 3 ngày, lệnh còn kẹt bước chờ QLSX), đợt mảnh bị chấm KCS nhiều lần hoặc số đạt âm, và trạng thái lệch (phiếu chờ ký của SKU đã huỷ, của lệnh đã huỷ / đã hoàn thành hoặc lệnh mà mọi SKU đã Kết thúc; lệnh huỷ còn dòng mua chưa mua, trạng thái lệnh lệch với SKU, SKU đang chạy chưa có phương án cắt duyệt hoặc chưa có xưởng / kho thành phẩm, việc chạy nền lỗi chưa ai xử lý quá 1 ngày). Mỗi phép kiểm có giải thích và cách xử lý; dòng mới phát sinh tô đỏ.', 'CHỈ ĐỌC, không tự sửa gì - xử lý theo dòng "Cách xử lý". Có dòng mới hoặc phép kiểm bị lỗi thì Admin nhận 1 thông báo/ngày (số dòng mới cộng dồn trong ngày); hết sạch bất thường thì thông báo tự đóng. Lần kiểm dừng giữa chừng thì trang vẫn hiện kết quả lần trước kèm băng đỏ. Phần tồn kho chỉ kiểm dòng vật tư, chưa kiểm tồn đoạn cắt / mảnh.'],
            ['Tình trạng hệ thống > "Reset dữ liệu demo"', 'Xoá dữ liệu mẫu còn sót trong trình duyệt (chủ yếu ảnh hưởng Nhật ký hoạt động).', 'KHÔNG xoá dữ liệu thật trên máy chủ (người dùng, đơn hàng, vật tư, kho...); hộp xác nhận của nút cũng ghi rõ điều này.'],
          ],
        },
      ],
      steps: [],
      result: 'Tránh hoang mang hoặc chủ quan sai khi thao tác các màn này.',
      warnings: [
        'Đừng dựa vào "Nhật ký hoạt động" làm bằng chứng pháp lý/kiểm toán chính thức — nó không đầy đủ và không đồng bộ đa thiết bị.',
        '"Cấu hình hệ thống": các trường thông tin công ty (tên, địa chỉ, điện thoại, email, mã số thuế, đơn vị tiền tệ) chỉ mang tính hiển thị tham khảo. Ô "Địa chỉ ERP dùng cho tem QR" (nếu còn hiện) không còn cần điền — xem bài riêng. Nhóm "Máy cắt" cũng có tác dụng thật, chia 3 khung: "Theo máy" (máy mặc định MC Laser / MC Tự động và thông số riêng từng máy: lưỡi cắt, tề đầu — MC Tự động mặc định 10 mm —, hệ số bó, số cây cắt tay tối đa, số cỡ đoạn tối đa mỗi kiểu cắt, bảng số cây/bó theo quy cách), "Theo xưởng" (số cỡ đoạn tối đa trên 1 cây, máy cắt bắt buộc) và "Bộ giải và gộp đơn" (cây chuẩn, cây đặt riêng, hao hụt, dư, thời gian giải tối đa, gộp đơn); màn Tối ưu cắt sắt đọc các thông số này. Ô nào nhập sai sẽ báo đỏ ngay dưới ô đó; lời giải thích dài của từng ô bấm "Xem thêm" mới mở. Hao hụt chỉ tính khúc thừa cuối cây (cùi), tề đầu/lưỡi cắt/đoạn dư không tính. Dải cây đặt riêng mặc định 4000–6500 mm, bộ giải dò từ cây chuẩn ra hai phía và lấy chiều dài đầu tiên đạt ngưỡng (gần cây chuẩn nhất). Khối "Số cỡ đoạn tối đa trên 1 cây theo xưởng" (số nguyên 1–10, để trống = không giới hạn riêng): bộ giải giữ cây chuẩn (và chiều dài đang có trong kho) trước, nới số cỡ trước; chỉ khi vẫn không đạt mới dò cây đặt riêng, ghi lý do ở dòng loại sắt; áp khi KHSX chọn xưởng lúc Tính. Khối "Máy cắt bắt buộc theo xưởng" (Không bắt buộc / MC Laser / MC Tự động): xưởng có máy bắt buộc thì mọi lượt tính dùng máy đó, KHSX không đổi được (mặc định Phước An = MC Tự động). Trong thông số MC Tự động, khối "Số cây/bó theo quy cách" (mỗi dòng 1 mã V20 / H13-26 / FI19 và các số cây/bó, dưới mã có chữ giải nghĩa như "Vuông 20", "Hộp 13×26", "Phi 19"; bảng có dữ liệu thì ô "Hệ số bó" chung bị khoá vì không dùng tới, xoá hết bảng = dùng lại "Hệ số bó" chung): quy cách ngoài bảng thì không tính được với MC Tự động (KHSX bấm Tính sẽ được báo, hỏi Sếp số cây/bó rồi thêm vào bảng). Thông số MC Laser có ô "Đoạn cuối tối thiểu" (mặc định 100 mm, 0 = tắt): nhát cắt cuối của máy laze phải ra 1 đoạn dài hơn số này, tính cả cùi - bộ giải chỉ xếp kiểu cắt laze thoả luật này. Ô gộp đơn (trong khung "Bộ giải và gộp đơn") là tối đa bao nhiêu SKU mỗi lệnh gộp (mặc định 2, nghiệp vụ chốt 08/12/2026 là 3) - luật này chặn khi tính và khi tạo lệnh. Ràng buộc mốc cần sắt cách nhau tối đa N ngày đã bỏ hẳn từ 08/12/2026 (thôi chặn từ 24/11), không còn ô cấu hình.',
        '"Cấu hình hệ thống" có tab "Mua hàng & kho" với khối "Đơn vị đếm" (mặc định Cái, Con, Tấm, Thùng, Bộ, Cuộn, Cây, Tờ, Nhãn, Hộp, Lon, Chân, Đôi, Can, Dây, Bình, Hũ, Đoạn, Gói). Nhập các đơn vị cách nhau dấu phẩy rồi bấm "Lưu thay đổi". Vật tư có đơn vị nằm trong danh sách được làm tròn lên số nguyên khi mua, nhận và xuất; kg, lít, mét, mm giữ số lẻ; sắt cây theo cách tính riêng. Mỗi đơn vị tối đa 20 ký tự, tối đa 60 đơn vị; danh sách để trống thì không vật tư nào tự làm tròn. Đổi danh sách có hiệu lực sau chừng nửa phút. Trong Danh mục > Vật tư, ô "Làm tròn khi mua" được ưu tiên hơn danh sách: để trống = theo danh sách đơn vị đếm, chọn "Ép làm tròn LÊN" hoặc "Ép GIỮ số thập phân" để đè lên cho riêng vật tư đó. Gõ đơn vị của vật tư cho đúng chữ (có dấu) như trong danh sách, ví dụ "Cái" chứ không phải "Cai".',
        '"Kiểm tra dữ liệu" có "Bản đồ luồng" các bước (Định mức, Đơn hàng, Cắt sắt, Sếp duyệt, Mua hàng, Tồn kho... đến Đóng gói, giao) ngay trên danh sách. Bấm vào một ga (hoặc một chip ở dòng "Cần gọi") để mở bảng chi tiết: bước nhận từ đâu và chuyển tới đâu, xu hướng 7 ngày, từng phép kiểm kèm số dòng. Bấm "Lọc … phép kiểm bên dưới" trong bảng để chỉ xem các phép kiểm của bước đó; bấm "Bỏ lọc" để xem đủ. Nút "Toàn màn hình" phóng bản đồ ra cả màn hình (bấm Esc để đóng bảng chi tiết, Esc lần nữa để thu nhỏ); bản đồ dùng được cả trên điện thoại.',
        'Màu từng ga trên bản đồ: Đỏ = có lỗi mức Cao; Vàng = có lỗi mức Trung bình / Thấp hoặc phép kiểm bị lỗi khi chạy; Xanh = đã kiểm ở lượt gần nhất, không thấy lỗi; Xám = chưa có phép kiểm, phép kiểm chưa chạy hoặc số liệu cũ (lỡ một lượt kiểm). Xám KHÔNG có nghĩa là ổn. Dòng mới phát sinh không đổi màu ga. Tàu chạy trên đường ray là luồng đang được giám sát (đường chấm = bước chưa giám sát); nút "Chuyển động: bật / tắt" ở thanh dưới tắt các hiệu ứng chạy (tàu, sóng, tia quét), máy đang bật "giảm chuyển động" thì luôn tắt.',
      ],
      tags: ['nhật ký hoạt động', 'reset dữ liệu demo', 'tình trạng hệ thống', 'cấu hình hệ thống', 'kiểm tra dữ liệu'],
      sourceRefs: ['src/modules/pages/Admin/AuditLogPage.tsx', 'src/modules/pages/Admin/SystemStatusPage.tsx', 'src/modules/pages/Admin/DataHealthSection.tsx', 'src/modules/pages/Admin/DataHealthMetroPanel.tsx', 'src/modules/pages/Admin/DataHealthMetroMap.tsx', 'src/modules/pages/Admin/SystemConfigPage.tsx'],
    },
  ],
};
