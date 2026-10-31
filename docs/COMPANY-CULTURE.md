# Văn hóa doanh nghiệp và bộ ấn phẩm

## Quản trị

Người dùng có vai trò `admin` hoặc `director` quản lý bộ văn hóa tại **CMS → Cấu hình → Văn hóa doanh nghiệp**. Dữ liệu được lưu thành JSON trong khóa `company_culture` của bảng `settings` hiện có; không tạo cơ sở dữ liệu hoặc kho dữ liệu riêng.

CMS quản lý:

- Tiêu đề và thông điệp chung.
- 12 nội dung giới thiệu khái quát dành cho website. Chỉ mục được bật **Xuất bản** mới xuất hiện công khai; không dùng các mục này cho quy trình, chính sách nhân sự, dữ liệu khách hàng hay nội dung vận hành nội bộ.
- Sáu giá trị cốt lõi dùng cho trang văn hóa và poster.
- 30 quy chế nội bộ VH-01 đến VH-30; bổ sung quy trình phối hợp, họp/báo cáo, quản lý tài liệu và tri thức, sử dụng AI, bảo mật/sự cố, nghỉ phép/bàn giao, ghi nhận đóng góp, xử lý vi phạm, cải tiến, nghỉ việc, tổ chức, phân quyền, khách hàng, phối hợp chuyên môn, chất lượng dịch vụ, thời hạn, tài chính, tài sản, môi trường công bằng và rà soát quy định.
- Các dự thảo trọng tâm về nội quy lao động/sổ tay nhân sự, lương-thưởng-phúc lợi, tài chính hồ sơ và quản lý hồ sơ pháp lý được bổ sung vào các mục liên quan VH-01, VH-02, VH-03 và VH-05.
- VH-08 có khung đánh giá hiệu quả tham khảo (35/20/20/15/10) và VH-30 phân biệt dự thảo, điều kiện ban hành, tích hợp/nghiệm thu Legal OS; các nội dung này vẫn là đề xuất, không thay thế rà soát hay phê duyệt.
- 20 biểu mẫu BM-01 đến BM-20 có trường dữ liệu chỉnh sửa được, phiên bản, trạng thái rà soát/phê duyệt và mẫu in A4. BM-11–BM-20 bổ sung biểu mẫu phối hợp công việc, biên bản họp, quản lý tài liệu, sử dụng AI, báo cáo sự cố, nghỉ phép/bàn giao, ghi nhận thành tích, xác minh nội bộ, đề xuất cải tiến và bàn giao nghỉ việc.
- Lịch sử tối đa 20 lần thay đổi, ghi lý do, nội dung trước/sau, người cập nhật và thời điểm.

Quy chế VH-01–VH-30, biểu mẫu BM-01–BM-20 và lịch sử chỉ có trong API quản trị được bảo vệ bởi quyền `admin`/`director`. Dữ liệu cũ có 10 quy chế/biểu mẫu được mở rộng mặc định khi tải lên CMS; nội dung 10 mục hiện có được giữ lại. API công khai trả về tiêu đề, thông điệp, các mục đã xuất bản và giá trị cốt lõi; không trả dữ liệu quy chế, biểu mẫu, ghi chú quản trị, lịch sử hoặc thông tin người cập nhật. Quy trình trạng thái đi tuần tự `Dự thảo → Chờ rà soát → Đã phê duyệt → Đang có hiệu lực`; trước khi rời trạng thái dự thảo, tài liệu phải có người phụ trách và người rà soát; trước khi phê duyệt phải có metadata người phê duyệt và ngày tương ứng. Thay đổi nội dung đã thông qua phải quay lại rà soát, tăng phiên bản và nhập lý do. Trạng thái không tự động làm tài liệu có hiệu lực pháp lý ngoài phạm vi quản trị nội bộ.

CMS hiển thị số lượng tài liệu theo trạng thái và cảnh báo các dự thảo chưa có đủ người phụ trách/người rà soát. Dữ liệu mặc định có thể để trống hai trường này, nhưng API từ chối chuyển tài liệu khỏi dự thảo nếu thiếu một trong hai. Chỉ ghi người đã được doanh nghiệp phân công thực tế; không dùng tên mặc định để vượt qua bước kiểm soát.

Nội dung mặc định là tài liệu khởi tạo để doanh nghiệp rà soát. Trước khi phê duyệt hoặc áp dụng, cần kiểm tra thẩm quyền, pháp luật lao động, thuế, đạo đức nghề nghiệp, bảo mật và các quy trình nghiệp vụ liên quan. Không đưa thông tin lương thưởng, nhân sự, khách hàng hoặc nội dung mật vào trang/ấn phẩm công khai.

## Trang công khai và ấn phẩm

Trang `/van-hoa-doanh-nghiep` hiển thị các nội dung đã xuất bản, đồng thời cung cấp ba mẫu A4:

1. **Sổ tay văn hóa** — nội dung công khai đã xuất bản và sáu giá trị cốt lõi.
2. **Poster sáu giá trị** — một trang tóm tắt sáu giá trị cốt lõi.
3. **Cẩm nang hội nhập** — các mục công khai liên quan đến triết lý, sứ mệnh, con người, đồng đội, phục vụ khách hàng và chính trực.
4. **20 biểu mẫu nội bộ BM-01–BM-20** — quản trị viên có thể chỉnh các trường và in/lưu PDF A4 trong CMS. Các mẫu phản ánh công việc, nhân sự, khách hàng và sự cố có thể chứa dữ liệu nhạy cảm; chỉ sử dụng trong phạm vi quyền được giao.

Trên trang công khai, chọn **In / lưu PDF A4** hoặc **Xuất ấn phẩm**, sau đó chọn máy in hoặc **Save as PDF** trong hộp thoại in của trình duyệt. Các ấn phẩm công khai được dựng từ API công khai nên không chứa quy chế hoặc biểu mẫu nội bộ. Các mẫu BM-01–BM-20 chỉ in trong CMS đã xác thực. Bản PDF không tự lưu vào hồ sơ hoặc gửi email.

## API

- `GET /api/system/company-culture/public`: không yêu cầu đăng nhập; chỉ trả dữ liệu công khai.
- `GET /api/system/company-culture/manage`: yêu cầu vai trò `admin` hoặc `director`.
- `PUT /api/system/company-culture/manage`: yêu cầu vai trò `admin` hoặc `director`; xác thực schema trước khi lưu.
