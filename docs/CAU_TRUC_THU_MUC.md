# Cấu trúc thư mục

Trạng thái: **đề xuất, chưa dời tệp** (23/12/2026). Chỉ dời sau khi mọi nhánh đang làm đã gộp, vì đổi chỗ tệp lúc nhiều nhánh cùng sửa sẽ gây xung đột ở hầu hết tệp.

## Nguyên tắc

Tham khảo cách sắp thư mục của atomic-crm (React, TypeScript), Twenty, NextCRM, Frappe CRM và Krayin. Chỉ học cách sắp xếp, không chép mã.

- Mỗi phân hệ một thư mục trong `modules/`. Cần sửa Báo giá thì chỉ mở `modules/quotes/`.
- Phép tính nằm trong `logic/` của phân hệ, tách khỏi giao diện. Trên Windows, `Dashboard.tsx` và `dashboard.ts` không được nằm chung một thư mục vì sẽ nạp nhầm.
- Phần nhiều phân hệ cùng dùng nằm ở `shared/`. Phân hệ chỉ nên gọi `shared/`, hạn chế gọi lẫn nhau.
- Đường dẫn nhập dùng `@/modules/...`, `@/shared/...` để dời tệp không phải đếm `../`.

## Sơ đồ mới

| Thư mục                | Nội dung                                    | Tệp                                                                                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modules/workspace/`   | Bàn làm việc, biểu đồ, theo dõi             | `Boards.tsx`, `Customize.tsx`, `Dashboard.tsx`, `DashboardCharts.tsx`, `Overview.tsx`, `Watching.tsx`, `logic/board-panels.ts`, `logic/dashboard.ts`, `logic/layout.ts`, `logic/workspace-overview.ts`, `logic/workspace.ts`, `useLayout.ts`, `usePins.ts` |
| `modules/customers/`   | Khách hàng, liên hệ, tiềm năng              | `CustomerCare.tsx`, `CustomerDirectory.tsx`, `CustomerOverview.tsx`, `CustomerTabs.tsx`, `LeadWeb.tsx`, `Leads.tsx`, `People.tsx`, `logic/customer-360.ts`, `logic/customer-demo.ts`, `logic/lead-report.ts`                                               |
| `modules/deals/`       | Cơ hội bán hàng                             | `DealTabs.tsx`, `logic/deal.ts`                                                                                                                                                                                                                            |
| `modules/quotes/`      | Báo giá                                     | `QuoteTabs.tsx`, `Quotes.tsx`, `logic/quote.ts`                                                                                                                                                                                                            |
| `modules/orders/`      | Đơn hàng, giao, thu, trả hàng, bảo hành     | `AfterForm.tsx`, `AfterSales.tsx`, `OrderSupply.tsx`, `Orders.tsx`, `logic/after-report.ts`, `logic/after-view.ts`, `logic/sales-after.ts`                                                                                                                 |
| `modules/products/`    | Hàng hóa, tồn kho, lô về, chính sách giá    | `Lots.tsx`, `Products.tsx`, `RuleDetail.tsx`, `StockLookup.tsx`, `logic/lots.ts`                                                                                                                                                                           |
| `modules/activities/`  | Công việc, lịch hẹn                         | `ActivityForm.tsx`, `Calendar.tsx`, `logic/calendar.ts`                                                                                                                                                                                                    |
| `modules/reports/`     | Báo cáo, mục tiêu                           | `Goals.tsx`, `Library.tsx`, `Reports.tsx`                                                                                                                                                                                                                  |
| `modules/dealers/`     | Đại lý và khách từ web                      | `Connect.tsx`, `Dealers.tsx`, `Live.tsx`, `Ranks.tsx`, `Sites.tsx`, `WebBlock.tsx`, `logic/dealers.ts`, `logic/names.ts`, `logic/sales-web.ts`, `logic/simulate.ts`, `logic/web-board.ts`, `logic/web-view.ts`                                             |
| `modules/chat/`        | VinaKIN Chat                                | `Agenda.tsx`, `ChatApp.tsx`, `HubContext.tsx`, `HubDesign.tsx`, `HubPanel.tsx`, `HubTools.tsx`, `RoomPages.tsx`, `Workspace.tsx`                                                                                                                           |
| `modules/group/`       | Công trình và kho media                     | `GroupWorkspace.tsx`, `useGroup.ts`                                                                                                                                                                                                                        |
| `shared/shell/`        | Khung trang, menu, thanh công cụ, tìm nhanh | `Appearance.tsx`, `BusinessMenuIcon.tsx`, `Catalog.tsx`, `Launcher.tsx`, `Notices.tsx`, `QuickBar.tsx`, `SalesPage.tsx`, `logic/notices.ts`, `logic/quick-find.ts`                                                                                         |
| `shared/ui/`           | Bảng, ô nhập, popup, biểu đồ dùng chung     | `Charts.tsx`, `DataTable.tsx`, `ListViews.tsx`, `Listing.tsx`, `Mark.tsx`, `Popup.tsx`, `SalesMetrics.tsx`, `SalesUI.tsx`, `SavedFilters.tsx`, `logic/tone.ts`                                                                                             |
| `shared/record/`       | Khung hồ sơ dùng chung cho mọi phân hệ      | `MenuDialogs.tsx`, `QuickActions.tsx`, `RecordDialog.tsx`, `RecordOverviews.tsx`, `RecordTabs.tsx`, `logic/record-figures.ts`                                                                                                                              |
| `shared/data/`         | Kiểu dữ liệu, phép tính, dữ liệu mẫu        | `logic/sales-calc.ts`, `logic/sales-model.ts`, `logic/sales-seed-after.ts`, `logic/sales-seed-profile.ts`, `logic/sales-seed-web.ts`, `logic/sales-seed.ts`, `logic/sales-store.ts`, `useSales.tsx`                                                        |
| `shared/presentation/` | Chế độ Trình bày 5 trang                    | `DesignPreview.tsx`, `SalesDemo.tsx`, `logic/presentation.ts`                                                                                                                                                                                              |
| `styles/`              | Toàn bộ CSS                                 | `chat-hub.css`, `chat-workspace.css`, `chat.css`, `group.css`, `light.css`, `quick-bar.css`, `sales.css`, `style.css`, `workspace.css`                                                                                                                     |

## Giữ nguyên chỗ

| Đường dẫn                                                                             | Lý do                                                |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `index.html`, `business.html`, `chat.html`, `CNAME`, `.nojekyll`, `assets/`, `fonts/` | GitHub Pages đọc từ gốc kho                          |
| `app/`                                                                                | Đường dẫn của Next.js; chỉ CSS chuyển sang `styles/` |
| `db/`, `app/api/`, `chatbot-worker/`                                                  | Không được sửa theo AGENTS.md                        |
| `lib/crm/` (security, guard, records, delivery, release và tệp máy chủ liên quan)     | Phần máy chủ và bảo mật, không được sửa              |
| `lib/web/`, `lib/group/`                                                              | Đã gọn theo nghiệp vụ                                |
| `config/`, `scripts/`, `tests/`                                                       | Giữ vị trí; chỉ đổi dòng nhập                        |

`docs/` chia ba nhóm: `huong-dan/` (cách dùng, trình bày), `tien-do/` (các đợt làm), `van-hanh/` (đưa lên máy chủ, nối web).

## Thứ tự làm

1. Các nhánh đang làm đã commit và gộp vào một nhánh, test đạt.
2. Dời bằng `git mv` trong một commit riêng, không sửa nội dung khác, để lịch sử từng tệp vẫn tra được.
3. Đổi dòng nhập, `scripts/preview.tsx`, `app/layout.tsx`, `tsconfig.json`, eslint và Dockerfile, `.dockerignore`.
4. Tạo lại bản tĩnh. HTML phải giống trước khi dời, trừ tên biến do bộ đóng gói đặt.
5. Chạy lint, typecheck, test, integration, build.

Test cũ chỉ đổi đường dẫn nhập, không đổi nội dung kiểm tra. AGENTS.md cấm sửa test cũ nên việc này cần chủ dự án đồng ý trước.
