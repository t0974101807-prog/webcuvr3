# REFACTOR ROADMAP
## Lộ trình Thực thi Refactor Hệ thống Legal OS (Phân kỳ Ưu tiên)

---

### Giai đoạn P0: Chuẩn hóa Điều hướng & Cấu hình AI Module (Hoàn thành Ngay)
- [x] **Cài đặt API AI trong CMS / Settings**: Bổ sung khu vực cấu hình API Key (Gemini API / Custom Provider), AI Temperature, Max Tokens & Toggles tính năng AI trong Admin Dashboard & AI Platform.
- [x] **Gộp Menu Cấp 1 về 11 Module Chuẩn**: Tinh gọn thanh điều hướng Sidebar tại `ERP.tsx` và `AdminDashboard.tsx`, xóa bỏ các menu dư thừa / trùng lặp chức năng.
- [x] **Khởi tạo Bộ Tài liệu Kiến trúc Chuẩn**: `LEGAL_OS_CONSTITUTION.md`, `SYSTEM_INVENTORY.md`, `MODULE_REGISTRY.md`, `INFORMATION_ARCHITECTURE.md`, `NAVIGATION_BLUEPRINT.md`, `DATA_OWNERSHIP.md`, `EVENT_CATALOG.md`, `REFACTOR_ROADMAP.md`, `AI_DEVELOPMENT_GUIDE.md`.

---

### Giai đoạn P1: Tách rời God Component (`ERP.tsx`)
- [x] Tách nhiều thành phần trình bày, modal, helper và màn hình hồ sơ sang `src/components/erp/`.
- [x] Tạo các module shell dùng chung trong `src/components/modules/ERPModuleRegistry.tsx` và áp dụng cho Dashboard, HR, Finance.
- [ ] Tách state, hành vi và nội dung từng miền nghiệp vụ khỏi `ERP.tsx` thành các Module Container độc lập. Các shell hiện tại chưa hoàn thành bước này.
- [ ] Tách `ERP.tsx` thành các Module Container độc lập trong `/src/components/modules/`:
  - `DashboardModule.tsx`
  - `CRMModule.tsx`
  - `ConsultationModule.tsx`
  - `LegalCaseModule.tsx`
  - `DocumentCenterModule.tsx`
  - `WorkflowModule.tsx`
  - `AIPlatformModule.tsx`
  - `FinanceModule.tsx`
  - `HRModule.tsx`
  - `AdminModule.tsx`

---

### Giai đoạn P2: Tối ưu hóa Performance & Realtime Synchronization
- [x] Lazy-load các workspace Admin, ERP và Client Portal trong `src/App.tsx`.
- [x] Lazy-load nhiều màn hình con và modal ERP qua `src/components/erp/ERPModuleRegistry.ts`.
- [ ] Lazy-load từng Module Container nghiệp vụ sau khi hoàn thành tách miền ở P1.
- [ ] Tối ưu hóa Firestore / WebSocket real-time event listener.
